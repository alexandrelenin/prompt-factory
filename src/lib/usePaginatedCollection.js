/**
 * usePaginatedCollection — scroll-infinite paginated hook for a PocketBase collection.
 *
 * Contract (D-06, PROD-07):
 *   const { items, loading, error, hasMore, totalItems, loadMore, refetchFromStart } =
 *     usePaginatedCollection(name, { filter?, sort? })
 *
 * Internals:
 *   - Fetches PAGE_SIZE (50) items per page using PocketBase getList.
 *   - page === 1 replaces the items array; page > 1 appends.
 *   - loadMore increments the page counter (triggers next fetch).
 *   - refetchFromStart resets items + page to initial state, increments reloadTick
 *     to force a fresh fetch even when other params haven't changed.
 *   - requestKey pattern copied from useCollection.js — unique counter per call
 *     prevents cross-request cancellation collisions. pb.cancelRequest in cleanup
 *     drops the SDK controller on unmount or param change.
 *   - err.isAbort from SDK-side cancellation is swallowed (no setState).
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'

// Module-scope monotonic counter — uniqueness across the entire app instance.
let __paginatedReqSeq = 0
const PAGE_SIZE = 50

export function usePaginatedCollection(name, { filter, sort } = {}) {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [totalItems, setTotalItems] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const refetchFromStart = useCallback(() => {
    setItems([])
    setPage(1)
    setReloadTick(t => t + 1)
  }, [])

  const loadMore = useCallback(() => {
    setPage(p => p + 1)
  }, [])

  // CR-01: reset pagination when the query params change — otherwise a filter/sort
  // change while page > 1 would append page N of the NEW result set onto items
  // from the OLD one (mixed lists, duplicate keys, page 1 never loaded).
  const paramsKey = `${name}|${filter ?? ''}|${sort ?? ''}`
  const prevKeyRef = useRef(paramsKey)

  useEffect(() => {
    if (prevKeyRef.current !== paramsKey) {
      prevKeyRef.current = paramsKey
      setItems([])
      if (page !== 1) {
        setPage(1)
        return // skip the stale page>1 fetch; effect re-runs with page=1
      }
    }

    let cancelled = false
    const requestKey = `usePaginated:${name}:${++__paginatedReqSeq}`
    setLoading(true)

    pb.collection(name)
      .getList(page, PAGE_SIZE, { filter, sort, requestKey })
      .then(result => {
        if (cancelled) return
        setItems(prev => page === 1 ? result.items : [...prev, ...result.items])
        setHasMore(result.page < result.totalPages)
        setTotalItems(result.totalItems)
        setLoading(false)
        setError(null)
      })
      .catch(err => {
        if (cancelled) return
        if (err?.isAbort) return
        setError(mapPbError(err))
        setLoading(false)
      })

    return () => {
      cancelled = true
      pb.cancelRequest(requestKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey, page, reloadTick])

  return { items, loading, error, hasMore, totalItems, loadMore, refetchFromStart }
}
