import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: cors });
}

const problems = new Map([["watery","A spinach dish or sauce is too watery."],["salty","A vegetable dish or sauce is too salty."],["thick","A vegetable soup or sauce is too thick."],["lumpy","A cooked sauce has lumps."]]);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: 'Sign in to get cooking help.' }, 401);

  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: 'Bearer ' + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user) return json({ error: 'Sign in to get cooking help.' }, 401);

    const body = await req.json().catch(() => null);
    const problem = typeof body?.problem === 'string' ? problems.get(body.problem) : undefined;
    if (!problem) return json({ error: 'Choose a cooking problem.' }, 400);

    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'Cooking tips are unavailable.' }, 503);
    const { data: allowed, error: quotaError } = await client.rpc('reserve_ingredient_swap');
    if (quotaError) return json({ error: 'Cooking tips are unavailable.' }, 503);
    if (!allowed) return json({ error: 'You’ve reached today’s Ask AI limit.' }, 429);

    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Give one practical, conservative fix in two plain-English sentences for the preset cooking problem. If it depends on knowing more about the dish, say so. Do not give advice for spoiled or unsafe food or make food safety guarantees.' }] },
        contents: [{ parts: [{ text: problem }] }],
        generationConfig: { maxOutputTokens: 512 },
      }),
    });
    if (!response.ok) return json({ error: 'Gemini is unavailable right now. Try again later.' }, 502);

    const data = await response.json();
    const candidate = data.candidates?.[0];
    const tip = candidate?.content?.parts
      ?.filter((part: { thought?: boolean }) => !part.thought)
      .map((part: { text?: string }) => part.text ?? '').join('').trim();
    if (candidate?.finishReason !== 'STOP' || !tip || tip.length > 400) {
      return json({ error: 'No short tip was available.' }, 502);
    }
    return json({ tip });
  } catch {
    return json({ error: 'Could not get a cooking tip. Please try again.' }, 502);
  }
});
