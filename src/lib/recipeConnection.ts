export class RecipeConnectionError extends Error {
  kind: 'offline' | 'unreachable' | 'server' | 'configuration';
  constructor(kind: 'offline' | 'unreachable' | 'server' | 'configuration') {
    super(kind === 'offline' ? 'You’re offline. Connect to the internet to share your recipe.'
      : kind === 'unreachable' ? 'We couldn’t connect. Check your internet connection and try again.'
      : kind === 'server' ? 'The recipe service is unavailable right now. Please try again later.'
      : 'Online sharing is unavailable right now. You can still save a draft.');
    this.name = 'RecipeConnectionError';
    this.kind = kind;
  }
}

export async function checkRecipeConnection(deps: {
  network: () => Promise<{ isConnected?: boolean; isInternetReachable?: boolean }>;
  probe: () => Promise<{ ok: boolean; status: number }>;
}): Promise<void> {
  const network: { isConnected?: boolean; isInternetReachable?: boolean } = await deps.network().catch(() => ({}));
  if (network.isConnected === false || network.isInternetReachable === false) throw new RecipeConnectionError('offline');
  let response: { ok: boolean; status: number };
  try { response = await deps.probe(); }
  catch { throw new RecipeConnectionError('unreachable'); }
  if (!response.ok) throw new RecipeConnectionError(response.status >= 500 ? 'server' : 'configuration');
}

/** A timed-out write may still reach the server; callers must retain the pending draft. */
export async function waitForRecipeShare<T>(operation: Promise<T>, timeoutMs = 60000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Sharing could not be confirmed.')), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}
