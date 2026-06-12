---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
reviewed: 2026-06-12T04:14:12Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - /home/alex/projects/prompt-factory/src/lib/exportUtils.js
  - /home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js
  - /home/alex/projects/prompt-factory/src/pages/Dashboard.jsx
  - /home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx
  - /home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx
findings:
  critical: 1
  warning: 8
  info: 7
  total: 16
status: issues_found
---

# Phase 18: Code Review Report

**Reviewed:** 2026-06-12T04:14:12Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues_found

## Summary

Reviewed the Phase 18 production-flow surface: the new `usePaginatedCollection` hook, the ProductionQueue refactor (pagination + copyDayN + realtime indicator + confirm modal), ProductionCalendar (click-navigate + realtime), Dashboard (new blocks + canonical status enum), and the async `copyToClipboard` change. Supporting libs (`useCollection.js`, `realtime.js`, `dates.js`) were read for cross-reference but are out of scope for findings except where the new code interacts with them.

The dominant defect is in the new pagination hook: **the page counter is never reset when the filter changes**, so the loadMore + filter-change combination appends pages from different result sets into one list (CR-01). Secondary issues cluster around pagination-awareness gaps in the Queue (full-page spinner on loadMore, day-bulk operations only seeing the loaded window, stats labeled "Total" showing only loaded counts) and missing error handling in `copyDayN`'s bulk mutation. Filter strings are built by string interpolation from a URL-controlled parameter instead of `pb.filter()`.

## Narrative Findings (AI reviewer)

### Critical Issues

#### CR-01: Pagination page/items not reset when filter or sort changes — mixed result sets appended

**File:** `/home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js:45-71`
**Issue:** The fetch effect depends on `[name, filter, sort, page, reloadTick]`, but nothing resets `page` to 1 or clears `items` when `filter`/`sort`/`name` change. Reproduction in ProductionQueue: load page 1, click "Carregar mais" (page=2, 100 items loaded), then change `filterDate` or `filterPage` (or arrive with a `?date=` URL change). The effect re-runs with `page=2` and the **new** filter, fetches page 2 of the new result set, and — because `page > 1` — **appends** it to the 100 items from the old filter. Result: a list mixing two different filters, possible duplicate record IDs (duplicate React keys), and page 1 of the new filter never loaded. If the new filter has fewer than 2 pages, an empty page is appended and the stale old-filter items remain on screen presented as the filtered result.
**Fix:**
```js
// Inside usePaginatedCollection — reset pagination when query params change:
const paramsKey = `${name}|${filter ?? ''}|${sort ?? ''}`
const prevKeyRef = useRef(paramsKey)

useEffect(() => {
  if (prevKeyRef.current !== paramsKey) {
    prevKeyRef.current = paramsKey
    setItems([])
    if (page !== 1) { setPage(1); return } // re-run with page=1; skip stale fetch
  }
  // ...existing getList fetch...
}, [paramsKey, page, reloadTick])
```
Any equivalent approach works (e.g., a separate reset effect keyed on `[name, filter, sort]` that bails out of the fetch while `page !== 1`), as long as a param change never issues a `page > 1` request against the new filter and never appends across filters.

### Warnings

#### WR-01: "Carregar mais" unmounts the whole page — loading guard not pagination-aware

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:230` (guard), `:703-712` (button)
**Issue:** `usePaginatedCollection` sets `loading=true` on every page fetch, including `loadMore`. The top-level guard `if (lPrompts) return <LoadingState .../>` therefore replaces the entire queue with a full-screen spinner every time the user clicks "Carregar mais", destroying scroll position and remounting the list. The button's own `{lPrompts ? 'Carregando…' : 'Carregar mais'}` branch is unreachable dead code — by the time `lPrompts` is true, the button no longer exists. This makes the PROD-07 infinite-load UX defective.
**Fix:**
```jsx
// Only show the full-screen loader on the initial load (no items yet):
if (lPrompts && prompts.length === 0) return <LoadingState label="Carregando prompts…" />
```
This keeps the list mounted during loadMore and makes the button's "Carregando…" state reachable.

#### WR-02: copyDayN bulk update has no error handling — unhandled rejection, no reconcile on partial failure

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:423-430`
**Issue:** After a successful clipboard copy, `copyDayN` runs `await Promise.all(generatedDay.map(p => updateItem(...)))` with no `try/catch`. If any of the up-to-5 updates fails (network drop, auth expiry, 404), the promise rejects: `onClick` does not await it, so it becomes an unhandled rejection — no `inlineError`, no `refetchPrompts()` to reconcile the records that DID update. The user sees "copied" with no indication that some prompts silently stayed in `generated` while others moved to `video_ready`. Contrast with `markDayPosted` (lines 389-401), which correctly catches and refetches.
**Fix:**
```js
try {
  await Promise.all(generatedDay.map(p =>
    updateItem('generated_prompts', p.id, {
      copied_for_flow_at: new Date().toISOString(),
      status: 'video_ready'
    })
  ))
} catch (err) {
  setInlineError(mapPbError(err).message)
} finally {
  refetchPrompts() // reconcile partial successes either way
}
```

#### WR-03: advanceStatus on an already-posted record rewrites `used_at` on every click

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:236-246` (and clickable pill at `:640-648`, modal button at `:766`)
**Issue:** When `currentStatus === 'posted'`, `nextStatus` resolves to `'posted'` again, and the update sets `used_at: new Date().toISOString()` — every click on a posted item's status pill (which remains fully clickable; only the arrow icon is hidden) issues a write that overwrites the original posting timestamp. The "Avançar Status" button in the view modal has the same problem. This silently corrupts the historical `used_at` data the calendar/dashboard era is supposed to rely on.
**Fix:**
```js
async function advanceStatus(id) {
  const prev = (prompts ?? []).find(p => p.id === id)
  if (!prev) return
  const currentStatus = pending[id]?.status ?? prev.status
  if (currentStatus === 'posted') return // terminal — nothing to advance
  const nextStatus = currentStatus === 'generated' ? 'video_ready' : 'posted'
  // ...
}
```
Optionally also `disabled={displayStatus === 'posted'}` on the pill.

#### WR-04: Day-level bulk actions and stats only see the loaded page window

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:389-401` (markDayPosted), `:211-220` (stats), `:492` ("Total"); `/home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js:52-57` (totalItems discarded)
**Issue:** With server-side pagination (50/page, sorted `production_date,post_slot`), a single day's prompts can straddle a page boundary. `markDayPosted(date)` filters `prompts` (loaded items only), so the confirm modal promises "Marcar **todos** os prompts de {date}" but only marks the loaded subset — unloaded same-day records silently stay un-posted. Likewise the stats pills labeled "Total / Aguardando / Vídeo Pronto / Postado" count only loaded items; the hook receives `result.totalItems` from PocketBase and throws it away, so "Total: 50" can display against a 300-record result set with no hint. `copyDayN` is less exposed (caps at 5) but uses the same loaded-window day group.
**Fix:** (1) Expose `totalItems` from the hook (`setTotalItems(result.totalItems)`) and render it for the "Total" pill, or relabel pills as "carregados". (2) Make `markDayPosted` operate server-side on the full day:
```js
const dayRecords = await pb.collection('generated_prompts').getFullList({
  filter: pb.filter('owner = {:o} && production_date = {:d} && status != "posted"',
                    { o: currentUserId, d: date })
})
await Promise.all(dayRecords.map(p => updateItem(...)))
```

#### WR-05: PocketBase filter built by string interpolation from URL-controlled input

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:117-121`
**Issue:** `filterDate` comes straight from `searchParams.get('date')` (user/URL-controlled) and is interpolated into the filter string: `` `production_date = "${filterDate}"` ``. A crafted URL like `?date=x" || status != "` injects operators into the filter expression — `||` binds looser than `&&`, so the injected clause escapes the `owner = "…"` conjunction and widens the query to everything the listRule allows. The API rule remains the security boundary (non-admins can't see other owners), but for an admin session this silently broadens scope, and for everyone it allows malformed-filter request errors from a shareable link. The SDK ships `pb.filter()` for exactly this.
**Fix:**
```js
const parts = []
if (currentUserId) parts.push(pb.filter('owner = {:id}', { id: currentUserId }))
if (filterDate) parts.push(pb.filter('production_date = {:d}', { d: filterDate }))
if (filterPage) parts.push(pb.filter('page_id = {:p}', { p: filterPage }))
const activeFilter = parts.join(' && ') || null
```

#### WR-06: Owner-scoping inconsistent across the three pages — counts disagree and Calendar realtime misses displayed records

**File:** `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:30`, `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx:23` vs `:29-35`, `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:112-121`
**Issue:** Queue fetches `generated_prompts` with an explicit `owner = "<id>"` filter; Dashboard and Calendar fetch the collection unfiltered, relying on the listRule. For an admin (the listRule grants admins all records), Dashboard's "N prompts prontos para hoje" and Calendar day counts include other users' prompts, while the `/queue?date=` link those very elements navigate to is owner-filtered — the count the user clicks does not match the list they land on. Additionally, Calendar's realtime subscription IS owner-filtered (`:29-35`) while its fetch is not: changes to other users' records that the Calendar displays never trigger `refetchPrompts`, so the grid shows stale data for exactly the records the subscription excludes.
**Fix:** Pick one scope and apply it to fetch + subscription consistently on all three pages. If these views are meant to be "my production", add `filter: ownerFilter` to the `useCollection('generated_prompts')` calls in Dashboard.jsx:30 and ProductionCalendar.jsx:23. If admins should see everything, drop the filter from the subscriptions too.

#### WR-07: Realtime "polling fallback" is a no-op — health ping result discarded, nothing reconnects or refreshes

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:153-157`
**Issue:** The 15s interval does `fetch(.../api/health).catch(() => {})` when realtime is disconnected, but the response is never used: it doesn't trigger an SSE reconnect (the SDK manages its own EventSource retry), doesn't call `refetchPrompts()`, and doesn't update `rtOnline`. The header comment and PROD-06 describe a "polling fallback", but while offline no data is ever refreshed — the user just sees a red pill while the queue silently goes stale. The fetch is effectively dead code generating network noise.
**Fix:** Make the fallback actually poll data while disconnected:
```js
const interval = setInterval(() => {
  if (!pb.realtime.isConnected) refetchPrompts()
}, 15000)
```
(or remove the interval entirely and let the SDK's auto-reconnect + `PB_CONNECT`-driven refetch handle recovery, updating the spec to match).

#### WR-08: Date-filter dropdown options derived from the already-filtered, already-paginated result

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:181-183`, `:522-531`
**Issue:** `uniqueDates` is computed from `prompts`, which is server-filtered by `filterDate` and truncated to loaded pages. Two consequences: (1) once a date filter is active, the dropdown contains only that one date — the user cannot switch directly to another date, only "Limpar filtros" first (a regression vs. the pre-pagination client-side filter where all dates stayed visible); (2) arriving from the Calendar with `?date=` set for a day that has zero prompts, the `<select value={filterDate}>` has no matching `<option>`, so the browser renders an empty/first-option selection while the URL filter is silently active — the UI shows "Todas as datas" while showing a filtered (empty) list. Same root cause limits the page dropdown (`usedPages`, `:186-189`).
**Fix:** Populate the dropdown from an unfiltered, cheap source (e.g., a separate small `getList` of distinct upcoming dates, or `useCollection('generated_prompts')` projected to dates) — or, minimally, always include the active `filterDate` as an option:
```jsx
{filterDate && !uniqueDates.includes(filterDate) && (
  <option value={filterDate}>{formatDateLabel(filterDate)}</option>
)}
```

### Info

#### IN-01: Unused import `AlertCircle`

**File:** `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:6`
**Issue:** `AlertCircle` is imported from `lucide-react` but never rendered.
**Fix:** Remove it from the import list.

#### IN-02: `pq_copied_prompts` / `pq_copied_captions` localStorage sets grow unbounded

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:165-170`, `:264-267`, `:310-314`
**Issue:** Copied-ID sets accumulate forever (IDs of long-deleted records included) and live only in this browser — at odds with the project's "dados fora do browser" goal; the copied-state is lost across devices while `copied_for_flow_at` already exists server-side for the bulk path.
**Fix:** Prune IDs not present in current data on load, or derive copied-state from `copied_for_flow_at` and drop localStorage.

#### IN-03: Dashboard "Atualizar" button does not refetch `pages`

**File:** `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:89`
**Issue:** The refresh handler calls `refetchPrompts/Slots/Speeches/Refs` but `pages` (used for the byPage goals section and "Páginas Ativas" KPI) is never refetched.
**Fix:** Destructure `refetch: refetchPages` from the `useCollection('pages')` call and include it in the handler.

#### IN-04: byPage progress bar divides by `daily_video_goal` without a zero/undefined guard

**File:** `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:208-211`
**Issue:** `(page.todayCount / page.goal) * 100` yields `NaN` (0/0) or `Infinity` when `daily_video_goal` is 0 or unset, producing an invalid `width: NaN%` style and a spurious green check for `0 >= 0`. Calendar guards its equivalent with `totalGoal > 0`; Dashboard does not.
**Fix:** `const pct = page.goal > 0 ? Math.min((page.todayCount / page.goal) * 100, 100) : 0` and gate the achieved check on `page.goal > 0`.

#### IN-05: View modal holds a stale record snapshot

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx:171`, `:742-772`
**Issue:** `viewPrompt` is the record object captured at open time. After "Avançar Status" or a realtime refetch, the modal keeps rendering the stale snapshot (status-dependent actions and `copyAndAdvance(viewPrompt)` checks `prompt.status` against the stale value).
**Fix:** Store the record id in state and derive the live record: `const viewRecord = prompts.find(p => p.id === viewId)`.

#### IN-06: Rejected prompts count toward daily goal/achievement

**File:** `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx:105`, `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:40,47`
**Issue:** Day counts and "Meta atingida" include prompts with `status = 'rejected'` (now a canonical status), so a day of rejected prompts can show the goal as achieved.
**Fix:** Exclude `rejected` from goal-progress counts if rejected output shouldn't count as production: `dayPrompts.filter(p => p.status !== 'rejected')`.

#### IN-07: `slotState` evaluated only at render time — "próximo/passou" badges go stale

**File:** `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx:18-27`, `:228-240`
**Issue:** Slot states are computed from `new Date()` during render with no timer; on an idle dashboard the "próximo" highlight never moves until something else re-renders. Also note `filtered` in the Queue (`ProductionQueue.jsx:195`) calls `a.production_date.localeCompare(...)` on the raw field — safe only while `production_date` is a required field in the schema; a single null record would crash the page to the ErrorBoundary.
**Fix:** Add a `setInterval` (e.g., 60s) tick state for slot recomputation; in the Queue sort, use `pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date))` for null-safety consistency with the grouping code.

---

_Reviewed: 2026-06-12T04:14:12Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
