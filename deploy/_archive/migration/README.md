# Migration: localStorage → PocketBase

One-shot script that imports Alex's localStorage snapshot into PocketBase.
Idempotent — re-running is always safe (existing records are skipped by legacy_id).

## Prerequisites

- Node.js 18+
- `snapshot-alex.json` present in this directory (see Step 1 below)

## Step 1 — Snapshot (gate: must exist before running the script)

If `snapshot-alex.json` already exists, skip this step.

To capture: open DevTools on the prompt-factory app, run in the console:

```js
const snapshot = {}
const keys = ['personas','pages','scenarios','outfits','technical_specs','speeches','generated_prompts']
keys.forEach(k => {
  const raw = localStorage.getItem('pf_' + k)
  snapshot[k] = raw ? JSON.parse(raw) : []
})
console.log(JSON.stringify(snapshot, null, 2))
```

Copy the output and save it to `deploy/_archive/migration/snapshot-alex.json`.

## Step 2 — Install dependencies

```bash
cd deploy/_archive/migration
npm install
```

## Step 3 — Dry run (MANDATORY before the real run)

```bash
PB_EMAIL=alexandre.lenin@gmail.com PB_PASSWORD=<password> node migrate.js --dry-run
```

Review the per-collection count table printed to stdout. Confirm the source counts
match your snapshot and the import counts look correct. Do not run the real script
until you have reviewed and approved the dry-run output.

## Step 4 — Real run

```bash
PB_EMAIL=alexandre.lenin@gmail.com PB_PASSWORD=<password> node migrate.js
```

## Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PB_EMAIL` | yes | — | Email of the alex user in PocketBase |
| `PB_PASSWORD` | yes | — | Password of the alex user |
| `PB_URL` | no | `https://prompt-factory-pb.readclarito.com` | Override PB base URL |

## Audit logs

After every run (real or dry-run), a file `migration-log-<timestamp>.json` is written
to `deploy/_archive/migration/`. It records per-collection source/imported/skipped counts,
any skipped generated_prompts with their unresolved refs, and the run timestamp.

## Import order

personas → pages → scenarios → outfits → technical_specs → speeches → generated_prompts

Canary seeds (Phase-3 test records with no legacy_id) are deleted after the real import.
