import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: cors });
}

const questions = new Map<string, string>([
  ['2:Onion', 'What can replace onion in creamy spinach, where chopped onion is softened in a pan before adding spinach?'],
  ['6:1 tbsp orange zest', 'What can replace 1 tablespoon of orange zest mixed into the batter of an orange malva pudding?'],
  ['6:1 tbsp apricot jam', 'What can replace 1 tablespoon of apricot jam stirred into orange malva pudding batter?'],
]);
const noSwap = { available: false };
const fields = ['substitute', 'amount', 'note'] as const;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: 'Sign in to ask for an ingredient swap.' }, 401);

  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: 'Bearer ' + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user) return json({ error: 'Sign in to ask for an ingredient swap.' }, 401);

    const request = await req.json().catch(() => null);
    if (typeof request?.demoId !== 'string') return json({ error: 'Choose a demo ingredient.' }, 400);
    const question = questions.get(request.demoId);
    if (!question) return json({ error: 'Choose a demo ingredient.' }, 400);

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'Ask AI is not available yet.' }, 503);
    const { data: allowed, error: quotaError } = await client.rpc('reserve_ingredient_swap');
    if (quotaError) return json({ error: 'Ask AI is temporarily unavailable.' }, 503);
    if (!allowed) return json({ error: 'You’ve reached today’s AI swap limit.' }, 429);

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'Give one practical substitute, one amount or ratio, and one short note about what changes. Keep each field under 140 characters. If unsure, return available false with empty strings. Never claim a substitute is safe for allergies.' }] },
          contents: [{ parts: [{ text: question }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                available: { type: 'BOOLEAN' },
                substitute: { type: 'STRING' },
                amount: { type: 'STRING' },
                note: { type: 'STRING' },
              },
              required: ['available', ...fields],
            },
            maxOutputTokens: 512,
          },
        }),
      },
    );
    if (!response.ok) {
      return json({ error: response.status === 429 || response.status === 503
        ? 'Gemini is busy or its free limit has been reached. Try again later.'
        : 'Could not get an AI suggestion.' }, 502);
    }
    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts;
    const output = parts?.filter((part: { thought?: boolean }) => !part.thought)
      .map((part: { text?: string }) => part.text ?? '').join('');
    const swap = JSON.parse(output ?? 'null');
    if (swap?.available !== true ||
        !fields.every(field => typeof swap[field] === 'string' && swap[field].trim() && swap[field].length <= 140)) {
      return json(noSwap);
    }
    return json({ available: true, substitute: swap.substitute.trim(), amount: swap.amount.trim(), note: swap.note.trim() });
  } catch {
    return json({ error: 'Could not get an AI suggestion. Please try again.' }, 502);
  }
});
