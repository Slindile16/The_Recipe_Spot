type User = { id: string; email?: string };
type Dependencies = {
  verify: (token: string) => Promise<User | null>;
  reauthenticate: (email: string, password: string) => Promise<string | null>;
  purgePhotos: (userId: string) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
};
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

export function createDeleteAccountHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    const reply = (status: number, error: string) => Response.json({ error }, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, 'Use POST.');
    const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401, 'Sign in again before deleting your account.');
    try {
      const user = await deps.verify(token);
      if (!user?.email) return reply(401, 'Sign in again before deleting your account.');
      // Bound the streamed body, including requests without Content-Length.
      const reader = request.body?.getReader();
      if (!reader) return reply(400, 'Enter your current password and type DELETE.');
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); return reply(413, 'Request too large.'); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      let body: { password?: unknown; confirmation?: unknown };
      try { body = JSON.parse(new TextDecoder().decode(bytes)); }
      catch { return reply(400, 'Invalid request.'); }
      if (!body || body.confirmation !== 'DELETE' || typeof body.password !== 'string' ||
          !body.password || body.password.length > 1024) {
        return reply(400, 'Enter your current password and type DELETE.');
      }
      // Supabase Auth applies its password-sign-in rate limits. Never log this body.
      if (await deps.reauthenticate(user.email, body.password) !== user.id) {
        return reply(403, 'Your password could not be verified.');
      }
      await deps.purgePhotos(user.id);
      await deps.deleteUser(user.id);
      return Response.json({ deleted: true }, { headers });
    } catch {
      return reply(503, 'Deletion could not finish. Some photos may already be removed. Please retry.');
    }
  };
}
