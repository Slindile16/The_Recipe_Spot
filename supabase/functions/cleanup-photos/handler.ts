export type PhotoBucket = 'avatars' | 'recipe-photos';
type Job = { id: number; bucket: PhotoBucket; path: string };
type Dependencies = {
  secret: () => string | undefined;
  jobs: (before: string) => Promise<Job[]>;
  referenced: (bucket: PhotoBucket, path: string) => Promise<boolean>;
  remove: (bucket: PhotoBucket, path: string) => Promise<boolean>;
  finish: (id: number) => Promise<void>;
  now?: () => number;
};
export function createPhotoCleanupHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return new Response('Use POST', { status: 405 });
    const secret = deps.secret();
    if (!secret || request.headers.get('Authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
    try {
      const cutoff = new Date((deps.now?.() ?? Date.now()) - 24 * 60 * 60 * 1000).toISOString();
      const jobs = await deps.jobs(cutoff);
      let removed = 0;
      for (const job of jobs) {
        if (!['avatars', 'recipe-photos'].includes(job.bucket)) continue;
        if (!await deps.referenced(job.bucket, job.path)) {
          if (!await deps.remove(job.bucket, job.path)) continue;
          removed++;
        }
        await deps.finish(job.id);
      }
      return Response.json({ processed: jobs.length, removed });
    } catch {
      return Response.json({ error: 'Cleanup could not finish; retry.' }, { status: 503 });
    }
  };
}
