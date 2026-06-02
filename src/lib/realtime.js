/**
 * useRealtimeCollection — subscribes to all record changes on `name`,
 * filtered server-side by `filter`. Calls `onEvent(event)` on each
 * realtime record change and `onConnect()` on every (re)connect so
 * the caller can refetch missed data.
 *
 * Contract (RT-01):
 *   useRealtimeCollection(name, { filter?, onEvent?, onConnect? })
 *
 * The hook does NOT maintain data state. It is a lifecycle wrapper only —
 * state management lives in the caller (e.g. useCollection + refetch).
 *
 * Cleanup contract:
 *   - `cancelled` flag prevents callbacks from firing after unmount.
 *   - Both subscribe Promises (for '*' topic and PB_CONNECT) are stored
 *     in refs. Cleanup chains: `promise.then(unsub => unsub()).catch(() => {})`
 *     so unsubscribe fires after the subscribe resolves, even when cleanup
 *     beats the Promise (React Strict Mode fast-unmount, Vite HMR).
 *
 * StrictMode contract:
 *   In dev, React mounts → cleans up → mounts again. The first cleanup sets
 *   `cancelled = true` and chains both unsub Promises. The second mount
 *   issues fresh subscriptions. No listeners accumulate.
 *
 * Dep array: [name, filter] — callbacks (onEvent, onConnect) are intentionally
 * excluded to avoid re-subscribing on every render. The caller must pass stable
 * references (e.g. from useCallback / refetch from useCollection) or accept
 * that the hook calls the latest in-scope closure via optional chaining.
 *
 * Security note (T-06-02):
 *   The `filter` option is a convenience scope — it limits what the server sends
 *   to this client. The real security boundary is the API rule set in Phase 5
 *   (`@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)`).
 *   Do NOT rely on the client filter as a security control.
 */
import { useEffect, useRef } from 'react'
import pb from './pb'

export function useRealtimeCollection(name, { filter, onEvent, onConnect } = {}) {
  // Store both subscribe Promises so cleanup can chain unsubscribe even
  // when the Promise hasn't resolved yet (Strict Mode fast-unmount).
  const unsubRef = useRef(null)
  const unsubConnectRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    // Subscribe to all record changes on `name` (server-side filtered by `filter`).
    const subPromise = pb.collection(name).subscribe(
      '*',
      (event) => {
        if (cancelled) return
        onEvent?.(event)
      },
      filter ? { filter } : {}
    )
    unsubRef.current = subPromise

    // Subscribe to PB_CONNECT to trigger a refetch on initial connect and every
    // reconnect (D-02/D-03). Fires AFTER submitSubscriptions() completes, so
    // all topics are re-registered before onConnect() triggers a data fetch.
    const connectPromise = pb.realtime.subscribe('PB_CONNECT', () => {
      if (cancelled) return
      onConnect?.()
    })
    unsubConnectRef.current = connectPromise

    return () => {
      cancelled = true
      // Chain unsubscribe AFTER subscribe resolves — safe when cleanup fires
      // synchronously before the subscribe Promise resolves (Strict Mode, HMR).
      subPromise.then(unsub => unsub()).catch(() => {})
      connectPromise.then(unsub => unsub()).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter])
}
