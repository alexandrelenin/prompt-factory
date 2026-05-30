# Backlog — prompt-factory-db

Itens não priorizados para milestone atual. Promover via `/gsd-review-backlog` ou criar fase com `/gsd-phase add` → `/gsd-mvp-phase`.

## Pós-Phase 9 (motor de concorrente) — deferred desta fase

### B-01 — Personas próprias distintas (PRIORIDADE)
Criar 3–10 personas próprias, visualmente distintas (idades, cabelos, tipos físicos e NOMES diferentes dos do Weuker — NÃO usar Ethan Sterling/Grant Mitchell etc).
- **Por quê:** barreira #1 contra "repete o mesmo personagem"; barato (essencialmente dados/seed em PocketBase).
- **Restrição:** originalidade (não copiar personas do Weuker — risco de conteúdo não-original na Meta). Ver memória [[phase09_competitor_engine_done]] e [[weuker_repo_separation_and_server]].
- **Escopo:** seed/migration de personas próprias na collection `personas` (owner=alex); opcional UI helper para gerar variações.

### B-02 — Importar Concorrente (modal) + geração de Scenarios
- Modal "Importar Concorrente": upload de `reels_data.json` (saída de scrape), limpa hashtags, preview/stats, salva em `competitor_refs` (reusa a collection da Phase 9).
- Geração de Scenarios com IA ancorada em concorrente (espelha a feature de Speeches da Phase 9).
- **Criar o endpoint `/api/generate-scenarios`** que falta no nosso Express (no app do Weuker era chamado mas não existia — 404).

### B-03 — Re-scrape próprio (opcional, futuro)
Fazer scrape próprio (reels mais recentes / outros concorrentes) para refrescar e divergir do pool importado do Weuker. Não urgente — o dataset atual (373 refs) serve de bootstrap.

---

## Nota estrutural (Alex, 2026-05-29)
Considerar mover o `.planning/` deste repo para dentro do repo do app (`prompt-factory`) num local apropriado, consolidando planejamento + código. A fazer depois de fechar o trabalho atual.
