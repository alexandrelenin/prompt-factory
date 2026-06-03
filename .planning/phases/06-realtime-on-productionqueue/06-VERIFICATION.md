---
status: passed
note: "In-scope code criteria pass (RT-01, RT-03, server-side RT-02 + funcionário isolation). RT-02 in-browser ~2s sync DEFERRED to infra (Cloudflare Tunnel edge) by Alex's decision 2026-06-02 — tracked as BACKLOG B-05, to ride with Phase 8 (Cloudflare). RT-04 deferred per D-01."
---

# Phase 06 — Verification: Realtime on ProductionQueue

**Date:** 2026-06-02
**Driven by:** Claude (chrome-devtools-mcp + node clients) · **Approval:** Alex
**Targets:** prod PB `https://pb.institutosintonia.com.br` + deployed app `https://prompt-factory.institutosintonia.com.br` (build `f38ddd8`)

Success criteria: RT-01 (hook cleanup), RT-02 (cross-device sync ~2s), RT-03 (1 SSE/tab), funcionário isolation. RT-04 (connection-status indicator) **DEFERRED per D-01**.

## Summary

| Criterion | Result | Evidence |
|-----------|--------|----------|
| RT-01 — hook cleanup (Strict-Mode/HMR safe) | **PASS** | code + 1 subscribe POST per mount; no leaked connections (RT-03) |
| RT-02 — server-side cross-device delivery | **PASS** | smoke-test vs prod; node subscriber <4s |
| RT-02 — **in-browser** reflect ~2s | **FAIL (infra)** | events do not reach the browser SSE; root cause = Cloudflare on `pb.` (see below) |
| RT-03 — exactly 1 SSE conn/tab after churn | **PASS** | instrumented: `[1,1,1,1,1]`, clean cleanup |
| Funcionário isolation (criterion #4) | **PASS** | smoke-test `expectNoEvent` |
| RT-04 — connection-status indicator | **DEFERRED** | D-01 |

**Verdict: PASS (with RT-02-visual deferred to infra).** All code-level criteria pass. The user-facing RT-02 (~2s visual sync in the browser) is blocked by the Cloudflare Tunnel edge on the `pb.` subdomain — an infra item, not Phase-6 code. Per Alex's decision (2026-06-02), this is **deferred to infra (BACKLOG B-05, to ride with Phase 8 / Cloudflare)** rather than blocking phase completion: the app works without it (manual refresh, as before realtime), nothing regressed.

---

## Task 1 — Smoke-test against prod (server-side RT-02 + isolation)

### Deviation D-06-03-1 (diagnose-and-fix)

First run crashed with `ReferenceError: EventSource is not defined` — PB realtime needs the browser `EventSource` (SSE) API, absent as a Node global (Node 22.22 only behind `--experimental-eventsource`). The `deploy/roles` scaffold never used realtime, so the 06-02 smoke-test lacked the polyfill. **Fix:** added `eventsource@^4.1.0` + `globalThis.EventSource = globalThis.EventSource ?? EventSource`. Commit `2cb1c62`.

### Result — PASS

```
[smoke-test] admin auth OK (id=p8ozl48ehimuhqh)
[smoke-test] funcionário auth OK (id=y8m3fu757kf23c1)
  → created record 4xdex1q55lwl31k (admin-owned)
PASS: RT-02 cross-device sync — admin subscriber receives own record event within 3s
  → created record 8wviyxu1fx62588 (admin-owned, func should not receive event)
PASS: Funcionário isolation — func subscriber does NOT receive admin-owned record event
[smoke-test] ALL ASSERTIONS PASSED — Realtime gate: OK
[smoke-test] cleanup done (2 records deleted)
EXIT_CODE=0
```

Server delivers owner-scoped events ≤3s and the Phase-5 API rule isolates the funcionário over SSE. No seed residue (try/finally).

---

## Task 2 — DevTools observation (Claude-driven)

App deployed to prod first (commit `f38ddd8` pushed + Coolify rebuild; container image tag flipped `eb3387d`→`f38ddd8`), approved by Alex.

### RT-03 — exactly 1 connection per tab — PASS

Instrumented native `EventSource` to count live-open `/api/realtime` connections; ran 5× navigation churn ProductionQueue→Calendar→ProductionQueue.

- Baseline after mount: `openRT = 1`.
- Open-connection count after each of the 5 cycles: **`[1, 1, 1, 1, 1]`**.
- Final: `openRT = 1`, `totalRT = 6` (1 initial + 5 clean remounts — each EventSource closed before the next opened).

The Promise-chain cleanup (`subPromise.then(unsub => unsub()).catch()`) holds: no leaked connections, exactly 1 active SSE per tab.

### RT-01 — single subscribe per mount — PASS

On each ProductionQueue mount: exactly **1** `POST /api/realtime` registering `generated_prompts/*` with the owner filter, plus 1 `onConnect→refetchPrompts` (no Strict-Mode double-subscribe in the prod build). Registered subscription body verified:
`generated_prompts/*?options={"query":{"filter":"owner = \"<smokeId>\""}}` — filter correct.

### RT-02 — in-browser reflect ~2s — FAIL (Cloudflare infra)

Method: logged into the app as `smoke@example.com` in a queue tab; created `generated_prompts` records owned by smoke from a separate node client (Device A); measured time for the app to refetch via a buffer-independent `fetch` wrapper counter.

- Node subscriber with the **identical** subscription (`owner = "<smokeId>"`) receives create/delete events in **<4s** — server delivery is correct.
- The **browser app refetched 0 times** in response to remote creates across **15s, 30s, and 45s** windows, in both a churned tab and a **fresh clean tab** (`reconnects: 0`, `openRT: 1`, correct subscription registered). Only the initial `onConnect` refetch fires reliably.

**Root cause (from the SSE stream response headers, `GET /api/realtime`):**

```
content-type: text/event-stream
content-encoding: gzip            ← Cloudflare gzip-compresses the SSE stream → buffers events
x-accel-buffering: no             ← PB origin asks NOT to buffer; overridden by Cloudflare's gzip
server: cloudflare ; alt-svc: h3=":443"
Request failed with net::ERR_QUIC_PROTOCOL_ERROR   ← browser HTTP/3 (QUIC) SSE connection fails
```

The `pb.` subdomain is orange-clouded (proxied). Cloudflare applies gzip to the `text/event-stream` (so events sit in the compression buffer instead of flushing per-event) and the browser's HTTP/3 SSE connection fails with `ERR_QUIC_PROTOCOL_ERROR`. Node (HTTP/1.1, no QUIC/gzip-on-stream) is unaffected — hence the server passes while the browser does not. This is the exact failure mode flagged in the project stack notes: "Cloudflare Free proxies SSE with idle timeouts… If issues: serve PB on a 'grey-clouded' DNS record (proxy off) or use Cloudflare Tunnel."

**This is an infrastructure config issue on the `pb.` subdomain, not a Phase-6 code defect.** RT-01/RT-03 and server-side RT-02 + isolation are all correct.

### Upstream defect — RT-02 criterion rested on a false research premise

`06-RESEARCH.md` (RT-02 row) asserted *"SSE EventSource under Cloudflare Tunnel (grey-cloud bypass confirmed)"*. That claim was **never verified and is false**: `pb.institutosintonia.com.br` is a Cloudflare **Tunnel** (CNAME → `cfargotunnel.com`), which cannot be grey-clouded — `proxied=false` makes it unresolvable and takes PB offline. The "~2s in the browser" success criterion was therefore built on an assumption (grey-cloud SSE bypass) that the actual architecture contradicts. The architecture was documented from the start (`.planning/research/ARCHITECTURE.md` + this phase's own research names the tunnel), so this was catchable at planning time. The research line has been corrected (2026-06-02). **Lesson recorded:** ground infra decisions in `ARCHITECTURE.md` before proposing options — see global memory `feedback-verify-before-offering-options`. (Note: `CLAUDE.md` `## Architecture` still says "not yet mapped" while the real map lives in `.planning/research/ARCHITECTURE.md` — a doc-hygiene gap that made the architecture easy to miss.)

### Remediation options (need Alex — Cloudflare/DNS change)

1. **Grey-cloud `pb.institutosintonia.com.br`** (disable Cloudflare proxy on the DNS record). Lets the SSE stream reach the browser un-gzipped, no QUIC. Lowest-effort; loses Cloudflare in front of PB (PB has its own TLS via Coolify/Traefik + native auth + rate limiting).
2. **Cloudflare Tunnel** for the PB host — keeps Cloudflare but with a tunnel that handles streaming correctly.
3. **Disable compression / Cloudflare optimization** for the `pb.` host (rule to skip gzip + disable HTTP/3) — keeps proxy on but stops buffering the stream.

All three are external Cloudflare/DNS actions requiring Alex's explicit approval (CLAUDE.md). Until one is applied, RT-02 stays at server-verified only (no in-browser ~2s sync).

No prod test records remain (all RT02-* seed records deleted; verified via filtered getFullList → delete).

---

## RT-04 — DEFERRED

No connection-status indicator ships in Phase 6 (decision D-01, 06-CONTEXT.md). No verification required.
