/**
 * useExportTemplates — hook that loads the export_templates collection from PocketBase.
 *
 * Returns:
 *   { templates, defaultTemplate, loading, error, refetch }
 *
 * defaultTemplate resolution:
 *   1. The record with is_default=true (from sort: -is_default,name — first result when present)
 *   2. templates[0] if no record has is_default=true
 *   3. null if the collection is empty
 *
 * When defaultTemplate is null the caller must fall back to the legacy
 * formatPromptForExport path (no templates configured yet).
 *
 * Follows the useCollection.js requestKey + cancelRequest pattern:
 *   - unique requestKey per effect run (not per component instance) to avoid
 *     collisions between concurrent hook instances
 *   - cleanup cancels the in-flight request via pb.cancelRequest(requestKey)
 *   - isAbort errors are swallowed (SDK-side cancellation, not a real failure)
 */
import { useState, useEffect, useCallback } from 'react'
import pb from './pb'
import { mapPbError } from './pbError'

// Module-scope monotonic counter — uniqueness across the entire app instance.
let __etSeq = 0

export function useExportTemplates() {
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const refetch = useCallback(() => setReloadTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    const requestKey = `exportTemplates:${++__etSeq}`

    setLoading(true)
    setError(null)

    pb.collection('export_templates')
      .getFullList({ sort: '-is_default,name', requestKey })
      .then(result => {
        if (cancelled) return
        setTemplates(result)
        setLoading(false)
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
  }, [reloadTick])

  // Resolve defaultTemplate:
  // 1. record with is_default=true (guaranteed first by sort: -is_default,name)
  // 2. templates[0] if no is_default
  // 3. null if empty
  const defaultTemplate = templates.length === 0
    ? null
    : (templates.find(t => t.is_default) || templates[0])

  return { templates, defaultTemplate, loading, error, refetch }
}

export default useExportTemplates
