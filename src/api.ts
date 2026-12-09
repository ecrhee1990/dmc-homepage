// One call shape for both backends: the real server (cookie session) or the in-browser preview.
declare const __ARTIFACT__: boolean;

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export const IS_ARTIFACT = typeof __ARTIFACT__ !== 'undefined' && __ARTIFACT__;

type Caller = (method: string, args?: unknown) => Promise<any>;

const serverCall: Caller = async (method, args) => {
  let res: Response;
  try {
    res = await fetch(`/api/rpc/${method}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'dmc' },
      body: JSON.stringify(args ?? {}),
    });
  } catch {
    throw new ApiError('network');
  }
  const body = await res.json().catch(() => ({ error: 'server_error' }));
  if (!res.ok || body.error) throw new ApiError(body.error ?? 'server_error');
  return body.result;
};

let local: Caller | null = null;
export async function call<T = any>(method: string, args?: unknown): Promise<T> {
  if (IS_ARTIFACT) {
    if (!local) local = (await import('./localBackend')).localCall;
    return local(method, args);
  }
  return serverCall(method, args);
}
