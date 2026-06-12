/**
 * usePaginatedCollection — scroll-infinite paginated hook for a PocketBase collection.
 *
 * Contract (D-06, PROD-07):
 *   const { items, loading, error, hasMore, loadMore, refetchFromStart } =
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
import { useState, useEffect, useCallback } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'

// Module-scope monotonic counter — uniqueness across the entire app instance.
let __paginatedReqSeq = 0
const PAGE_SIZE = 50

export function usePaginatedCollection(name, { filter, sort } = {}) {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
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

  useEffect(() => {
    let cancelled = false
    const requestKey = `usePaginated:${name}:${++__paginatedReqSeq}`
    setLoading(true)

    pb.collection(name)
      .getList(page, PAGE_SIZE, { filter, sort, requestKey })
      .then(result => {
        if (cancelled) return
        setItems(prev => page === 1 ? result.items : [...prev, ...result.items])
        setHasMore(result.page < result.totalPages)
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
  }, [name, filter, sort, page, reloadTick])

  return { items, loading, error, hasMore, loadMore, refetchFromStart }
}
