---
quick_id: 260608-jdw
slug: phase16-tech-debt
date: 2026-06-08
status: complete
repo: prompt-factory (sibling) — code; prompt-factory-db — tracking
commits: ec91bc4, b8b3a40, 373c032, 156adde
deploy: pushed to origin/main 2026-06-08 → Coolify auto-deploy
source: 16-REVIEW.md (WR-01..04)
---

# Quick Task 260608-jdw Summary — Phase 16 tech debt (WR-01..04)

Resolveu os 4 warnings de qualidade/robustez da code review da Phase 16
(`16-REVIEW.md`), todos no repo sibling `prompt-factory`. 4 commits atômicos,
build verde em cada um, **sem push** (deploy fica a critério do Alex).

## Fixes

### WR-01 — clamp `intensitiesExpanded` (commit ec91bc4)
`src/lib/promptEngine.js:389`. `flatMap(i => [i-1,i,i+1])` gerava 0/negativos
(quando `i=1`) e 5 (quando `i=4`). Adicionado `.filter(v => v >= 1 && v <= 4)`.
Sem mudança de comportamento com os dados atuais de prod (não há falas de nível 0),
mas remove o erro de lógica silencioso na camada 3 da ladder.

### WR-02 — strip de diacríticos robusto (commit b8b3a40)
`api/server.js:55`. O range literal de combining marks (`U+0300–U+036F`) embutido
no source podia ser corrompido por editores/encoding e falhar silenciosamente,
descartando falas geradas. Trocado por `/\p{Diacritic}/gu` (Unicode property escape
— sem combining chars literais no source). Verificado por teste de comportamento:
`CONEXÃO EMOCIONAL → conexão emocional`, `Romance → romance`, etc.

### WR-03 — `speech_code` à prova de colisão (commit 373c032)
`src/pages/BulkGenerator.jsx:144`. O código era `AI${speechesRaw.length + 1 + i}`;
`refetchSpeeches()` é async e não-awaited, então dois bulks na mesma sessão
calculavam a mesma base e emitiam códigos duplicados. Trocado por
`AI${Date.now()}-${i}`.

### WR-04 — pré-popular `usedOutfitCount` / COH-05 cross-session (commit 156adde)
`src/pages/BulkGenerator.jsx:270-276`. No path por-página, `usedScenarioCount` era
pré-populado a partir dos prompts do mesmo dia/página, mas `usedOutfitCount` começava
vazio — então `OUTFIT_DAILY_CAP=2` só valia dentro de um único bulk. Espelhado o
seeding para roupas (`p.outfit_id`). Fecha o gap COH-05 cross-session registrado no
audit v2.0.

## Verification
- `node --check` em promptEngine.js e server.js: pass.
- `npm run build` (vite): pass em WR-03 e WR-04 (1609 módulos, ~377 kB).
- Teste de comportamento Node para `normalizeEmotion` (WR-02): variantes acentuadas
  normalizam corretamente.
- 4 commits atômicos, todos `local only` (não em origin/main).

## Deploy
- Pushed `caa1580..156adde` → `origin/main` em 2026-06-08 → Coolify auto-deploy.
  Usuários precisam hard-refresh (Ctrl+Shift+R) para soltar o bundle cacheado.

## Out of scope / not done
- **Path persona-only do BulkGenerator (WR-04):** não pré-popula nem
  `usedScenarioCount` nem `usedOutfitCount` (internamente consistente, geração
  ad-hoc de persona única sem contexto de página) → fora de escopo.
- **INFO IN-01..03** (comentário de migration, enum `engagement_goal`): cosméticos,
  não tocados.
- **PromptGenerator single-prompt divergence:** by design (ENG-03).

## Notes
- Cross-repo: código no sibling `prompt-factory`; tracking aqui no `prompt-factory-db`.
- Para deployar: `git push origin main` no `prompt-factory` → Coolify auto-deploy.
  Usuários precisam hard-refresh (Ctrl+Shift+R) para soltar o bundle cacheado.
