# Backlog — prompt-factory-db

Itens não priorizados para milestone atual. Promover via `/gsd-review-backlog` ou criar fase com `/gsd-phase add` → `/gsd-mvp-phase`.

## Pós-Phase 9 (motor de concorrente) — deferred desta fase

### B-01 — Personas próprias distintas ✅ CONCLUÍDO (2026-06-03)
- 11 personas próprias com arquétipo e nomes próprios já existem (Mateo/rancheiro, Rafael/bombeiro, Lorenzo/magnata, Bruno/capitão, Daniel/médico, Thiago/vinhateiro, Otávio/escritor, Víctor/arquiteto, Emilio/chef, Andrés/músico, Joaquín/carpinteiro).
- 9 personas do Weuker (sem arquétipo, 0 refs) **deletadas** em prod (backup em `deploy/personas-cleanup/`). Ethan Sterling mantida `inactive` (664 prompts históricos a referenciam).
- Fix: `Bulk/PromptGenerator` agora filtram personas por `status=active` (commit `ad693d0`, em prod) — a inativa não aparece mais no dropdown. Verificado em prod: dropdown lista só as 11 próprias.

### B-02 — Importar Concorrente (modal) + geração de Scenarios ✅ JÁ FEITO (Phase 10)
- Modal "Importar Concorrente" existe (`src/components/ImportCompetitorModal.jsx`, no Speeches).
- `/api/generate-scenarios` **existe** (server.js:217) + "Gerar com IA" por arquétipo no Scenarios.jsx. (O backlog dizia 404 — desatualizado.)
- Anchoring no concorrente: **já presente** — `SCENARIO_SYSTEM_PROMPT` termina com `+ guideSection` (o `competitor-style-guide.json`), exatamente como speeches/captions/outfits. NB: o "anchoring" do app é via esse style-guide estático, NÃO lê `competitor_refs` ao vivo — e o Speeches também não. Os dois usam o mesmo mecanismo.
- **Possível enhancement futuro (NÃO no escopo original):** alimentar `competitor_refs` (373 reels importados) ao vivo na geração de speeches E scenarios, em vez do style-guide estático. Decidir se vale.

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

### B-05 — RT-02 realtime no browser via Cloudflare — ✅ RESOLVIDO (Phase 22-02, 2026-06-12)

**RESOLUÇÃO (2026-06-12, Phase 22-02):** Verificado em prod no browser (chrome-devtools, app prod, smoke user) — o indicador **"ao vivo"** (⚡, `text-brand-primary`) está **conectado** na Production Queue, **zero erro de console** (sem `ERR_QUIC_PROTOCOL_ERROR`). Diagnóstico HTTP: o `text/event-stream` em prod **NÃO tem mais `content-encoding: gzip`** e o `PB_CONNECT` flusheia pelo edge em **~140ms** (TTFB 0.13–0.15s pelo Cloudflare vs 0.019s na origin) — sem buffering. As condições do defeito original (gzip no event-stream + QUIC error) não reproduzem mais. **Nenhuma mudança no Cloudflare foi necessária** (sequência D-05 não precisou ser aplicada; WAF/proxy preservados, sem grey-cloud). Polling de fallback continua no código (não removido).

**Histórico do defeito original (Phase 6):** A Phase 6 entregou o hook + wiring + smoke-test; RT-01, RT-03 e RT-02 **server-side** + isolamento do funcionário passaram contra prod. O que **não** funcionava era o RT-02 **visual no browser** (atualizar sozinho em ~2s): o `pb.` é Cloudflare **Tunnel** e o edge quebrava o stream SSE do browser — `content-encoding: gzip` no `text/event-stream` (bufferizava eventos) + `net::ERR_QUIC_PROTOCOL_ERROR` (HTTP/3). Cliente node (HTTP/1.1) recebia em <4s — era exclusivamente o caminho browser↔edge.
- **Impacto:** baixo. App funciona; usuário dá refresh pra ver mudança de outro device (igual antes do realtime). Caveat: uma conexão SSE fica tentando/falhando em background na ProductionQueue (barulho, não quebra).
- **Conserto (reversível, casar com Phase 8 / Cloudflare):** (1) Compression Rule desligando compressão pro host `pb.` (cirúrgico, por-host); (2) HTTP/3 off na zona (reversível, cai pra HTTP/2). Depois re-verificar RT-02 no browser. Alternativa maior: repointar `pb.` pra fora do tunnel (grey-cloud real, expõe origin).
- **Evidência completa:** `06-VERIFICATION.md`. Defeito upstream: `06-RESEARCH.md` afirmava "grey-cloud bypass confirmed" (falso p/ tunnel) — já corrigido.

---

## Nota estrutural (Alex, 2026-05-29)
Considerar mover o `.planning/` deste repo para dentro do repo do app (`prompt-factory`) num local apropriado, consolidando planejamento + código. A fazer depois de fechar o trabalho atual.
