/**
 * Minimal Typert Remote caller for the file-explorer endpoints. The shared
 * `/api` channel serves every Remote through the api-gateway interceptor
 * (`/api/<namespace>/<method>` with a `client-request` envelope), so this
 * surface needs no generated remote client — the wire shape is the same one
 * the connection's generic RPC caller uses.
 * @module @deepseek-ai/dsh-client-ui-file-explorer/client
 */

/** The carrier result every Remote call resolves to. */
export type RemoteCarrier<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string; readonly details: object } }

/**
 * Call one Typert Remote endpoint over the shared /api channel. The single
 * `request` parameter of both file-explorer methods travels under its wire
 * name, so the args object is `{ request: <payload> }`.
 * @param method - `namespace/method`, e.g. `fileExplorer/list`.
 * @param payload - the invocation request object (may be empty).
 * @returns the carrier result; transport failures reject.
 */
export async function callRemote<T>(method: string, payload: unknown): Promise<RemoteCarrier<T>> {
  const rpcId = `file-explorer-${Math.random().toString(36).slice(2)}`
  const response = await fetch(`/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args: { request: payload ?? {} } } }),
  })
  if (!response.ok) {
    throw new Error(`file-explorer transport: HTTP ${response.status}`)
  }
  const full = (await response.json()) as { type: string; rpcId: string; result: RemoteCarrier<T> }
  if (full.rpcId !== rpcId) {
    throw new Error('file-explorer: rpcId mismatch')
  }
  return full.result
}
