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

## Débito técnico — Phase 7 (backup)

### B-04 — Cópia off-host dos backups (OPS-03) — PRÓX. MILESTONE
Phase 7 entrega backup automatizado **on-host** (PB `/api/backups` no volume `pb_data`) +
restore drill. A cópia off-host foi **adiada como débito técnico** (decisão Alex, 2026-05-29).
- **Por quê adiado:** seguir sem isso por agora; durabilidade contra perda do host druska fica p/ depois.
- **Destino pretendido:** rsync para o servidor **artur**.
- **Resolver ao retomar:** host/IP + usuário SSH do artur; direção da transferência
  (push druska→artur vs pull artur←druska); SSH sem senha entre os hosts; path de destino.
- **Risco enquanto pendente:** um único host (druska) — perda do volume = perda dos backups também.

---

## Débito técnico — Phase 6 (realtime)

### B-05 — RT-02 realtime no browser via Cloudflare (DEFERIDO p/ Phase 8) — INFRA, não código
A Phase 6 entregou o hook + wiring + smoke-test; RT-01, RT-03 e RT-02 **server-side** + isolamento do funcionário passaram contra prod. O que **não** funciona é o RT-02 **visual no browser** (atualizar sozinho em ~2s): o `pb.` é Cloudflare **Tunnel** e o edge do Cloudflare quebra o stream SSE do browser — `content-encoding: gzip` no `text/event-stream` (bufferiza eventos) + `net::ERR_QUIC_PROTOCOL_ERROR` (HTTP/3). Cliente node (HTTP/1.1) recebe em <4s — é exclusivamente o caminho browser↔edge.
- **Impacto:** baixo. App funciona; usuário dá refresh pra ver mudança de outro device (igual antes do realtime). Caveat: uma conexão SSE fica tentando/falhando em background na ProductionQueue (barulho, não quebra).
- **Conserto (reversível, casar com Phase 8 / Cloudflare):** (1) Compression Rule desligando compressão pro host `pb.` (cirúrgico, por-host); (2) HTTP/3 off na zona (reversível, cai pra HTTP/2). Depois re-verificar RT-02 no browser. Alternativa maior: repointar `pb.` pra fora do tunnel (grey-cloud real, expõe origin).
- **Evidência completa:** `06-VERIFICATION.md`. Defeito upstream: `06-RESEARCH.md` afirmava "grey-cloud bypass confirmed" (falso p/ tunnel) — já corrigido.

---

## Nota estrutural (Alex, 2026-05-29)
Considerar mover o `.planning/` deste repo para dentro do repo do app (`prompt-factory`) num local apropriado, consolidando planejamento + código. A fazer depois de fechar o trabalho atual.
