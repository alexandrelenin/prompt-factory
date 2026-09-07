---
type: doc
name: testing-strategy
description: Test frameworks, patterns, coverage requirements, and quality gates
category: testing
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Testing Strategy

Testing here is deliberately lightweight: there is **no test framework** (no Jest/Vitest). The tests are **plain Node scripts** that import the real pure modules in `src/lib/` and assert with a tiny hand-rolled `eq()` helper, exiting non-zero on failure. This fits the project's constraint of small, ceremony-free changes — a test is just `node <file>`. Coverage focuses on the **pure logic** that is easy to break and expensive to debug in production: the prompt/image engines, formality bands, and export serialization. UI pages and PocketBase I/O are verified manually against a running app, not unit-tested.

## Test Types

- **Unit (pure logic)** — plain Node, no framework. Files live in `src/lib/__tests__/` named `*.test.js`. Each imports the real module under test (e.g. `../formality.js`) and runs assertions. Current suites:
  - `formality.test.js` — formality bands / adjacency (`src/lib/formality.js`)
  - `promptEngine.speechLayers.test.js`, `promptEngine.falaPool.test.js` — prompt assembly & speech pools (`src/lib/promptEngine.js`)
  - `imageEngine.test.js` — image prompt building (`src/lib/imageEngine.js`)
  - `exportUtils.test.js`, `exportVideos.test.js` — export serialization (`src/lib/exportUtils.js`)
- **Integration** — none automated. AI generation + PocketBase persistence are exercised manually via the running app and the PB admin UI.
- **E2E** — none automated. Optional manual browser checks use the `playwright` skill wrapper (see root `CLAUDE.md`).

## Running Tests

```
- One suite:    node src/lib/__tests__/formality.test.js
- All suites:   for f in src/lib/__tests__/*.test.js; do node "$f" || exit 1; done
- Build check:  npm run build   # the closest thing to a CI gate
```

> There is no `npm test` script and no watch/coverage mode — run the files directly.

## Quality Gates

- **Modules under test must stay pure** — no `pb`/`storage` imports in `src/lib/formality.js`, `promptEngine.js`, `imageEngine.js`, `exportUtils.js`, so the Node tests can import them without a running backend.
- **A green build (`npm run build`) is the minimum bar** before deploy, since deploy pulls `main` HEAD.
- When you change engine logic, run the matching `*.test.js` and add a case for the new behavior (the existing suites document their intent in the file header — follow that style).
- No enforced coverage percentage; correctness of the pure logic is the priority.

## Troubleshooting

If a test file can't be run with bare `node`, check it isn't importing a module that pulls in the PB SDK — that's the usual cause and means the logic under test leaked an I/O dependency. Keep the assertion helper and header-comment convention consistent with the existing suites so the files stay self-documenting.
