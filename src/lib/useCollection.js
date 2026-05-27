/**
 * useCollection — canonical async-read hook for a PocketBase collection.
 *
 * Contract (D-01, D-03, D-05, D-07):
 *   const { data, loading, error, refetch } = useCollection(name, { filter?, sort?, deps? })
 *
 * Internals:
 *   - Single useEffect runs on mount + when [name, filter, sort, reloadTick, ...deps] change.
 *   - Each effect run gets a UNIQUE requestKey (`useCollection:<name>:<seq>`). The PocketBase
 *     SDK keys its internal cancellation controller by requestKey, so unique keys prevent two
 *     concurrent hook instances from silently aborting each other via the SDK's auto-cancel.
 *   - Cleanup: sets `cancelled = true` (setState guard) AND calls `pb.cancelRequest(key)`
 *     to drop the SDK's controller entry immediately.
 *   - `err.isAbort` errors from SDK-side cancellation are swallowed (no setState).
 *
 * Pitfall 1 (RESEARCH §"Auto-cancel vs user abort"):
 *   NEVER pass an abort-signal option to a PocketBase SDK call. The SDK's
 *   `initSendOptions` unconditionally overwrites the user-supplied signal with
 *   its own controller whenever auto-cancellation is on (default). The canonical
 *   pattern is `requestKey` + `pb.cancelRequest()` — no client-side controller
 *   in this hook.
 *
 * StrictMode contract:
 *   In dev, React mounts → cleans up → mounts again. The first cleanup fires
 *   `cancelled = true` + `pb.cancelRequest(key1)`; the second mount issues a
 *   fresh request under `key2`. The SDK rejects the first request with
 *   `isAbort=true`, which the catch branch ignores. The second resolves and
 *   sets state once. No double-setState, no leaks.
 *
 * Growth guard (D-07):
 *   When `import.meta.env.DEV && result.length > 1000`, emits a single
 *   `console.warn` per resolve. This is the trigger to revisit getFullList →
 *   paginated getList. NOT a runtime throw — production is unaffected.
 */
import { useState, useEffect, useCallback } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'

// Module-scope monotonic counter — uniqueness across the entire app instance.
let __reqSeq = 0

export function useCollection(name, { filter, sort, deps = [] } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [reloadTick, setReloadTick] = useState(0)

  const refetch = useCallback(() => setReloadTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    const requestKey = `useCollection:${name}:${++__reqSeq}`

    setState(s => ({ ...s, loading: true, error: null }))

    pb.collection(name)
      .getFullList({ filter, sort, requestKey })
      .then(result => {
        if (cancelled) return
        if (import.meta.env.DEV && result.length > 1000) {
          console.warn(
            `[useCollection] '${name}' returned ${result.length} rows — consider paginated getList.`
          )
        }
        setState({ data: result, loading: false, error: null })
      })
      .catch(err => {
        if (cancelled) return
        // SDK cancelled us via pb.cancelRequest() — not a real failure.
        if (err?.isAbort) return
        setState({ data: null, loading: false, error: mapPbError(err) })
      })

    return () => {
      cancelled = true
      pb.cancelRequest(requestKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter, sort, reloadTick, ...deps])

  return { ...state, refetch }
}
