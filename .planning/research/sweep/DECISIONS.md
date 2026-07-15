# Varredura guiada v3 — Decisões do Alex

Registro das decisões tomadas na sessão interativa tela-a-tela (2026-06-11).
Insumo direto para REQUIREMENTS.md da v3.0.

## 1. ProductionQueue

- **Copiar próximos 5 (demanda 1):** CONFIRMADO. Pega os 5 próximos `generated` do filtro ativo (página+data), ordena por horário, formato `buildMarkdown` (Flow agent), marca como copiado.
- **Persistência do "copiado":** PocketBase — campo `copied_for_flow_at` (datetime nullable) em `generated_prompts`. (Conflito 2 → caminho B.)
- **Fixes pequenos da Queue:** TODOS entram na v3 — clipboard com await/try-catch + toast (não avançar status se a cópia falhar), guard `posted` em advanceStatus, fix preview (primeira linha não-vazia), fix data ISO no modal, remover dead code `exportAllAsMarkdown`.
- **Realtime UX:** indicador ⚡ ao vivo / 🔴 offline + polling de fallback ENTRAM na v3, junto com o fix B-05.
- **"Marcar tudo postado":** adicionar confirmação simples.

## 2. BulkGenerator

- **Tracking de falas (demanda 2 / Conflito 1 → caminho B):** campos `last_used_at` + `use_count` na collection `speeches`, com migration + backfill do histórico de `generated_prompts`.
- **Escopo do dedup:** GLOBAL — fala usada nunca repete, em qualquer página/persona.
- **Pool insuficiente:** avisar + pedir confirmação ANTES de gerar (bloqueante) — instrução original do Alex.
- **Prioridade:** falas IA recém-geradas primeiro (`last_used_at = null`) — instrução original do Alex.
- **Fixes pequenos:** TODOS entram — chunking dos `Promise.all`, feedback visual no `copyOne`, validação de range de datas, label do modal (`slotLabel`), dedup de falas IA cross-página na mesma rodada.
- **B-02 live refs:** alimentam SÓ a IA de falas/legendas (substituem o style-guide estático); não tocam o prompt Veo3 diretamente.

## 3. Speeches

- **Prioridade IA:** só as falas geradas na rodada atual têm prioridade máxima; o resto do pool segue "nunca usada primeiro, mais antiga primeiro".
- **CTA na fala (demanda 3b):** campo `cta_type` nas speeches (ex: pergunta_ab, opiniao_direta, experiencia, desafio) + SYSTEM_PROMPT instruído a variar com peso menor em "desafio" ("te atreves"). Evitar keyword-CTAs ("Comenta X") — risco de alcance.
- **Refs→Falas:** NÃO criar fluxo de promoção; catálogos permanecem separados (refs são insumo da IA via B-02).
- **Banner de pool na tela:** mostrar falas disponíveis + atalho "Gerar mais com IA" (parte da demanda 2).
- **Fixes pequenos:** TODOS entram — "pega" nos filtros, speech_code robusto, chunking, modal IA auto-fecha, progresso no import, erro com timeout, mensagem de filtro vazio. Paginação server-side fica para depois (registrar como future).

## 4. Scenarios

- **Variação de cenas (demanda 3 / Conflito 3 → caminho A):** campo estruturado `scenario_type` (select: solo, situational_character, vehicle, movement) + engine consome o campo. Considerar reaproveitar/normalizar o `categoria_variedade` existente (hoje ignorado pelo engine).
- **Mix diário:** quota leve — pelo menos 1–2 dos 5 prompts do dia com cena não-solo, com fallback se o catálogo do arquétipo não tiver.
- **Catálogo existente:** re-tag das ~330 cenas via IA + revisão do Alex, E gerar ~20–30 cenas novas de movimento/veículo/situacional por arquétipo.
- **Fixes pequenos:** TODOS entram — Promise.allSettled com contagem "X de Y salvos", campo archetype no modal manual, filtro de categoria robusto (usar archetype, não prefixo de código), limpar inlineError, modal de confirmação no delete, constantes compartilhadas (ARCHETYPES/CATEGORY_LABELS em lib).

## 5. Engine + API

- **B-02 mecanismo:** script CRON de refresh do `competitor-style-guide.json` (roda no druska, ex. semanal) — NÃO client-no-body, NÃO Express↔PB. "Ao vivo" vira "periódico", aceito pelo Alex.
- **API hardening:** SIM aos dois — Bearer token interno (middleware) + Structured Outputs (json_schema) nos 3 endpoints que usam regex (captions, scenarios, outfits).
- **Legenda separada:** SIM — campo caption próprio no retorno do engine e em `generated_prompts`, junto do trabalho de CTA/legendas IA.
- **ENG-03 (já aprovado na milestone):** unificar `generateRandomPrompt` → delegar para `generateSlotPrompt`.
- **Nota:** Bulk sempre usa spec `standard` — specs de movimento/filha nunca entram no automático; resolver junto com scenario_type/quota (decisão tela 4).

## 6. PromptGenerator

- **ENG-03 coerência no manual:** AVISAR, não bloquear — alerta amarelo quando a escolha manual conflita com o slot; coerência plena vale no Random e no Bulk.
- **Random Generate:** passa a usar `posting_slots` do PB (intensidade/emoção/formalidade do slot mais próximo) — "bulk de 1".
- **Legenda no manual:** IA opcional (botão/toggle), template como fallback.
- **Fixes pequenos:** TODOS — reusar dados carregados no random (eliminar 6 fetches/clique), sync do selectedSlot, guard de duplo-save, remover dead code (matchedOutfits), slotsRaw no loading guard.
- **Correção ao dossiê:** formality JÁ existe em posting_slots (quick 260605-iuu); o PromptGenerator só não repassa.

## 7. GeneratedPrompts

- **Status canônico:** UNIFICAR o enum entre GeneratedPrompts/Queue/Calendar (provável: generated → video_ready → posted + rejected) com migration dos valores legados (draft/approved/used).
- **Escala:** paginação server-side + atualização otimista (sem refetch total) para `generated_prompts` ENTRAM na v3 — é a collection que mais cresce e encarece o copiar-5.
- **Fixes pequenos:** TODOS — clipboard com erro, memoização do sort, dismiss de erro, export .md com metadados, sync do modal pós-refetch, confirm estilizado, título pt-BR.
- **Auditoria de falas:** exibir/filtrar a fala usada (speech_id) nesta tela — visibilidade do tracking da demanda 2.

## 8. ProductionCalendar

- **Navegação:** clicar num dia → abre a ProductionQueue filtrada naquela data.
- **Meta:** agregada como hoje, corrigida (apenas páginas ativas; status canônico).
- **Fixes:** TODOS — filtro de owner, só páginas ativas na meta, realtime, memoização (Map por data), NaN da barra com meta 0, título pt-BR, semana começando na segunda.

## 9. Outfits

- **Curadoria:** filtro/busca por arquétipo + badge de arquétipo no card (padrão replicável nas demais telas de catálogo).
- **IA runtime:** MANTER OpenAI nos 4 endpoints; cargas grandes de catálogo na v3 (re-tag, cenas novas) via subagentes Claude no desenvolvimento.
- **Fixes:** TODOS — archetype no form manual, limpar erro inline, payload limpo no edit, código IA sem colisão (refetch/timestamp), confirm estilizado, custo legível.

## 10. Personas

- **Personagens situacionais:** modelados NA CENA (descrição mínima inline, sem identidade fixa), **MAS com suporte a cenas onde quem fala é o personagem secundário** (ex.: a filha fala algo, a mãe dá o conselho). Implica um atributo de "quem fala" na cena situacional (speaker: main | companion) e o engine/buildPrompt atribuindo a fala ao personagem certo no prompt Veo3.
- **Fixes:** TODOS — archetype no modal (CRÍTICO: edit pela UI hoje apaga o arquétipo), erro inline ao reabrir, truncamento condicional, botão Nova Persona no EmptyState, payload limpo, loading/guard em save e delete.

## 11. Slots

- **Escopo:** slots continuam GLOBAIS (por-página registrado como candidato futuro).
- **Fixes:** TODOS — EmptyState com botão, botão reativar inativo, ordenar cards por horário, validação intensidade 1–4 (alinhar com clamp do engine), X do modal limpa erro, alerta no card quando emotion_categories vazio.
- **time_bucket override no modal:** NÃO na v3 (derivação por horário cobre).

## 12. TechnicalSpecs

- **camera_type:** campo enum estruturado na spec (standard, companion/daughter, dialogue, walk/movement, vehicle) + engine casa a spec com o `scenario_type` da cena sorteada — viabiliza a variação no Bulk e elimina acoplamento por substring de nome.
- **Fixes:** TODOS — EmptyState com botão, guard de duplo-save, erro inline, cameraStyle deixa de ser dead code (entra no prompt junto com camera_type).

## 13. Dashboard

- **Extras (todos os 3):** bloco "próximos 5 a copiar" (link p/ Queue filtrada), badge de pool de falas abaixo do limiar, bloco competitor_refs (total + idade do style-guide).
- **Fixes:** TODOS — fuso local no "hoje" (UTC bug), slots lidos do posting_slots + indicador de slot correto (fecha implementação incompleta da Phase 13), filtro server-side do histórico, aviso de erro de pages, realtime, dead import.

## 14. Pages

- **Delete com dependências:** avisar + confirmar ("X prompts, Y na fila") — órfãos mantidos (histórico preservado), sem cascade.
- **Fixes:** TODOS — EmptyState com botão, payload limpo, guard de duplo-save, mapPbError no delete, estado do modal limpo no X, meta 0 permitida.
- **Notas:** daily_video_goal É usado (Dashboard/Calendar); múltiplas personas por página NÃO necessário (variação modelada na cena).

## 15. Login/Auth

- **Fixes:** TODOS — authRefresh reativo (redirect imediato em falha), 401 via navegação React em vez de hard reload (protege geração bulk em andamento), role reativo na sidebar, validação de campos customizada, indicador de role.
- **Senha:** "esqueci minha senha"/troca de senha no app NÃO entram na v3 (admin UI do PB cobre; solo operation).

---

## Resumo de itens FORA da v3 (decididos na varredura)

- Funcionário↔páginas (v4 — Alex opera sozinho).
- B-03 implementação do re-scrape (relatório de viabilidade ENTREGUE em .planning/research/RESCRAPE-VIABILITY.md; GO/NO-GO fica pós-v3).
- Slots por página.
- Paginação server-side de speeches (registrar future; generated_prompts SIM entra).
- Migrar endpoints IA para Claude API (mantém OpenAI).
- Fluxo refs→falas (catálogos separados).
- "Esqueci minha senha"/SMTP.
- time_bucket override no modal de Slots.
- Múltiplas personas por página.
