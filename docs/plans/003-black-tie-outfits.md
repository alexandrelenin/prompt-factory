# 003 — Roupas black-tie · rascunho para revisão

_Criado: 2026-07-18. Handoff auto-contido — dá pra limpar o contexto e retomar só com este arquivo + a memória `prompt-catalog-variety-gaps`. Segue o espírito do `002-family-scenarios.md`._

> **Decisão tomada 2026-07-18 → ver "## Decisão" logo abaixo.** O caminho escolhido é **banda de formalidade** (não o fold da Opção A original). O ajuste de motor já está feito e testado (commit `6ca5f7f`). Falta: gerar o `.draft.json` dos outfits + deploy + import (esses escrevem em prod → precisam de aprovação). As seções originais ("⚠️ Dependência crítica" etc.) ficam abaixo como registro da investigação.

## Decisão (2026-07-18) — caminho escolhido: **banda de formalidade** (sem fold)

O Alex definiu: black-tie deve ser **uma das opções da noite, não fixo diário**. Solução (refina a "Opção A" original, sem reclassificar os formais):

- **Banda no slot 20h = `{formal, black-tie}`.** O sorteio de outfit alterna entre formal e black-tie → black-tie vira ocasião, e **o tier formal sobrevive** (sem fold — resolve o efeito colateral que a Opção A original tinha).
- **Ajuste de motor — ✅ FEITO (commit `6ca5f7f`).** A formalidade do slot agora aceita **banda** (CSV `"formal,black-tie"` ou array), espelhando o que `intensities` já faz por slot. Lógica extraída pra `src/lib/formality.js` (`filterByFormality`/`parseFormalityBand`), teste `src/lib/__tests__/formality.test.js` (18 casos). String única = comportamento clássico → **mudança inerte até um slot receber banda** (retrocompatível; deploy seguro, não muda nada da saída atual).
- **Cobertura = 17 outfits (11 black-tie + 6 formal).** Todos os 11 archetypes ganham 1 black-tie. Pra a rotação valer pros 11 (e não virar black-tie-diário nos 6 que hoje **não têm formal** — bombeiro, capitao, carpinteiro, escritor, rancheiro, vinhateiro), esses 6 ganham **também 1 formal**. Assim todo archetype tem ≥1 formal + ≥1 black-tie e alterna. *(Ajustável: dá pra aceitar black-tie mais frequente nos "stretch" e cadastrar menos formais.)*
- **Frequência do black-tie** = proporção black-tie vs formal no pool da noite daquele archetype (ex.: 2 formal + 1 black-tie ≈ 1/3 das noites).
- **Cadência inalterada:** continua 5 posts/dia; só o post das 20h passa a alternar formal/black-tie (diferente da Opção B, que somava um 6º post).
- **⚠️ Ordem do rollout importa:** (1) **deploy do motor primeiro** (inerte), (2) importar os 17 outfits, (3) **por último** o PATCH do slot 20h → `formality="formal,black-tie"` (é o que ativa). Fazer o PATCH antes do deploy deixaria a noite **sem restrição de formalidade** temporariamente (o motor antigo não entende a banda e cai no "sem restrição").

## Por que isso existe

A revisão de 17/07 e a re-medição de 18/07 acharam **black-tie = 0**: zero das 193 roupas do catálogo têm `dress_code=black-tie`, e zero dos 1.756 prompts gerados saíram black-tie. A faixa de formalidade está comprimida em casual (84) + smart-casual (71) + formal (10) + **sem dress_code (28)**. Detalhes na memória `prompt-catalog-variety-gaps`.

Fit de público: o público é **mulheres 40+** e a fantasia é **silver-fox aspiracional**. Black-tie = "ele me levou à gala/ópera/premiação" — um dos apelos mais fortes possíveis. É o maior gap de variedade ainda intocado depois do 002.

## Estado atual (verificado no código + prod, 18/07)

- **Schema OK — sem mudança necessária.** `outfits.dress_code` é um `SelectField` com valores `["casual","smart-casual","formal","black-tie"]` (migration `1700000009_catalog_expansion_fields.js:33`). **`black-tie` já é valor válido** — diferente do 002, não há pré-requisito de schema.
- **Outfits hoje (active):** 190 ativos + 3 inativos. Por archetype: cada um dos 11 tem **15 outfits específicos** (rancheiro e vinhateiro têm 20), + **20 genéricos** (archetype vazio). `dress_code` ativo: casual 84 · smart-casual 71 · formal 10 · vazio 25.
- **Os 10 `formal` existentes** estão concentrados em 5 archetypes: medico 4 · magnata 2 · arquiteto 2 · musico 1 · chef 1. **Os outros 6** (bombeiro, capitao, carpinteiro, escritor, rancheiro, vinhateiro) **não têm nenhum outfit formal nem black-tie.**
- **`posting_slots` (5 ativos)** e sua `formality`: `08:00`=casual · `11:00`=casual · `14:00`=smart-casual · `17:00`=smart-casual · **`20:00`=formal**. Nenhum slot é black-tie.

## ⚠️ Dependência crítica (o coração do plano — NÃO pular)

**Adicionar roupas black-tie sozinho NÃO faz elas aparecerem.** A seleção de outfit é gateada pela `formality` do **slot** (não do cenário), em `src/lib/promptEngine.js:626-645`. A cena **não tem** sinal de formalidade nenhum — só um bucket de horário (`sceneBucket` usa `time_of_day`). Quem carrega formalidade é o `posting_slot`.

Como o filtro funciona (linhas 627-642): quando o slot tem `formality` (e em prod **todos os 5 slots têm**), ele filtra o pool de roupas para **`dress_code` exato**; se não houver exato, cai pros **vizinhos ordinais** (`getAdjacentFormality`, `FORMALITY_ORDER=['casual','smart-casual','formal','black-tie']`); só se não houver vizinho é que mantém o pool.

O que isso significa pra black-tie **hoje**:

| Slot | formality | black-tie entra? |
|---|---|---|
| 08:00 / 11:00 | casual | ❌ (vizinho de casual = só smart-casual) |
| 14:00 / 17:00 | smart-casual | ❌ (vizinhos = casual, formal — black-tie não) |
| 20:00 | formal | ⚠️ **só pros 6 archetypes SEM outfit formal** (exato vazio → vizinho `['smart-casual','black-tie']`), e ainda misturado com smart-casual. Pros 5 archetypes COM outfit formal, o exato-formal ganha e **black-tie é excluído** |

**Veredito:** com a config atual, se você só cadastrar roupas black-tie, elas aparecem de forma **inconsistente e rara** — nunca pros 5 archetypes com outfit formal, e só às vezes pros outros 6. **Não resolve o gap.**

**Além disso — per-archetype é obrigatório, não compartilhado.** O pool de outfit é `matchOutfits.length>0 ? matchOutfits : fallbackOutfits` (`promptEngine.js:~462`): roupa genérica (sem archetype) **só é usada quando o archetype não tem NENHUMA roupa específica**. Como todos os 11 archetypes têm 15-20 específicas, um outfit black-tie **genérico nunca seria sorteado**. Os 20 genéricos de hoje já são peso morto por isso. → **black-tie tem que ser por archetype.**

### O que destrava (a decisão que é sua) — ⚠️ SUPERSEDED pela "## Decisão" no topo

> _As opções A/B/C abaixo foram o material de decisão. O Alex escolheu uma **variante da A** — banda `{formal, black-tie}` no slot 20h **sem fold** — viabilizada por um ajuste de motor (a banda), que na prática é a "Opção C reduzida". Mantido abaixo como registro._

Pra black-tie ser selecionado de forma **determinística**, precisa existir um `posting_slot` com formalidade que inclua black-tie. Opções consideradas:

- **Opção A (recomendada, data-only, sem mudar cadência):** **retag do slot `20:00` de `formal`→`black-tie`** + **reclassificar os 10 outfits `formal` existentes → `black-tie`** (um terno de negócio vira base de gala; o público 40+ não distingue "formal" de "black-tie", e evita órfãos) + **cadastrar black-tie pros 6 archetypes sem formal**. O slot das 20:00 é `noite` → casa com a fantasia "date/gala noturna" e evita incoerência tipo smoking-de-manhã-na-oficina. Resultado: black-tie garantido às 20:00 pros 11 archetypes, sem post extra, sem mudança de engine.
  - ⚠️ Efeito colateral: o tier **`formal` some** (vira black-tie). Formal hoje é 9.8% da saída — some/vira black-tie. Aceitável pro público, mas é sua chamada.
- **Opção B (data-only, +1 post/dia):** manter `20:00=formal` e **adicionar um 6º slot** (ex.: `21:30`) com `formality='black-tie'`. Preserva o tier formal, mas **muda a cadência** (6 posts/dia em vez de 5) — precisa da sua aprovação sobre ritmo de postagem.
- **Opção C (mudança de engine, fora deste plano):** acoplar formalidade-de-cena ↔ formalidade-de-outfit, ou deixar black-tie competir no slot formal mesmo com formal exato presente. Maior, vira plano próprio.

> Qualquer opção A/B envolve **escrever em `posting_slots` e/ou `outfits` em prod → precisa da sua aprovação** (mesma regra do 002).

### Sobre cenas de ocasião (gala/ópera/premiação) — OPCIONAL, não gate

A cena **não influencia** a seleção de outfit (não há acoplamento cena↔formalidade no engine — a cena é sorteada só pelo bucket de horário). Então **adicionar cenas de gala NÃO destrava black-tie** e NÃO garante "smoking na gala". Prender black-tie ao slot noturno (Opção A) já evita a pior incoerência (smoking de manhã). Cenas de ocasião são **nice-to-have** de coerência visual, não dependência. Coerência garantida (smoking sempre em cenário de gala) seria feature de engine (Opção C) — não neste plano.

## Abordagem proposta + decisões (ajuste à vontade)

1. **Roupas black-tie por archetype** (1 por archetype, 11 no total como base). Descrições em **português** (estilo da casa pra outfits — ver amostra `MAG1`), com `style` e `color_palette`.
2. **Fold do tier formal** (Opção A): os 10 `formal` viram `black-tie`. Alternativa: manter formal e ir de Opção B.
3. **Trigger de slot:** Opção A (retag 20:00→black-tie) como default recomendado.
4. **Sem cenas de ocasião** nesta rodada (opcional/futuro; não é gate).
5. **Fit universal:** magnata/capitao/chef/musico/arquiteto/escritor/medico usam black-tie natural; rancheiro/carpinteiro/bombeiro/vinhateiro é "forçado" no realismo — mas a fantasia é aspiracional, então um look de gala serve pra qualquer silver-fox (western black-tie, smoking grafite do self-made, etc.). Recomendo cobrir os 11.

### Conjunto inicial proposto (ilustrativo — **pendente da decisão de slot acima**)

Códigos `BT-<ARQ>-01` (mesma convenção limpa do `FAM-` do 002; sem colisão com `MAG1` etc.). Descrições curtas aqui; o `.draft.json` import-ready (descrição cinematográfica completa em PT) é **follow-up** depois que você fechar A vs B.

| Archetype | Código | dress_code | Descrição curta | Paleta |
|---|---|---|---|---|
| magnata | BT-MAG-01 | black-tie | Smoking preto clássico, lapela acetinada, gravata borboleta de seda | preto, branco, prata |
| capitao | BT-CAP-01 | black-tie | Dinner jacket azul-meia-noite, elegância náutica de gala | azul-meia-noite, branco |
| chef | BT-CHE-01 | black-tie | Dinner jacket branco marfim sob black-tie, gala gastronômica | marfim, preto |
| musico | BT-MUS-01 | black-tie | Dinner jacket de veludo bordô, aura de performer | bordô, preto |
| arquiteto | BT-ARQ-01 | black-tie | Smoking preto minimalista de corte impecável | preto, grafite |
| escritor | BT-ESC-01 | black-tie | Smoking clássico com borboleta, noite de premiação literária | preto, branco, dourado suave |
| medico | BT-MED-01 | black-tie | Smoking preto elegante, jantar beneficente | preto, branco |
| vinhateiro | BT-VIN-01 | black-tie | Dinner jacket de veludo bordô-escuro, gala da vindima | bordô, preto |
| rancheiro | BT-RAN-01 | black-tie | Smoking preto com toque western (bolo tie/botas de couro) | preto, prata |
| carpinteiro | BT-CAR-01 | black-tie | Smoking grafite bem ajustado, elegância do self-made | grafite, preto |
| bombeiro | BT-BOM-01 | black-tie | Smoking preto clássico, gala de caridade do corpo de bombeiros | preto, branco, vermelho sutil |

## Próximos passos (caminho: banda de formalidade)

1. ✅ **Ajuste de motor (banda de formalidade)** — feito e testado (commit `6ca5f7f`; `formality.js` + 18 testes; build/testes verdes; retrocompatível/inerte).
2. ✅ **Deploy do motor em prod** (2026-07-20) — Contabo `SOURCE_COMMIT=a7d8861` (inclui `6ca5f7f`); prod 200 o deploy todo. Webhook do staging **desligado** (o double-deploy 503 recorreu → promover staging só via API a partir de agora).
3. ✅ **Draft dos 17 outfits** — `003-black-tie-outfits.draft.json` (11 black-tie + 6 formal), validado.
4. ✅ **Importado em prod** (2026-07-20) via `scripts/import-outfits.py` (rodando no contabo, container direto): 17 criados, **black-tie 0 → 11**, formal 10 → 16.
5. ✅ **PATCH no slot 20h** → `formality="formal,black-tie"` (id `4kfj0yu766folrp`). Banda **ativa**. Verificado: os 11 archetypes têm formal+black-tie no pool da noite → rodízio garantido pra todos.
6. ✅ **Lote de teste gerado + verificado (2026-07-20).** Lote dia 30 (40 prompts, 8 páginas): **20h = 3 formal + 5 black-tie, zero smart-casual** — a banda saiu impecável, black-tie só nas 20h. 2 dos posts black-tie são cenas de família (FAM-CAR-03, FAM-CHE-02). black-tie deu 5/8 nesse dia (varia por dia; medico dilui com 4 formais).
7. ✅ **Verificado em prod.** (O "vazamento smart-casual às 20h" observado nos lotes 07-24→28 é de posts gerados **antes** do black-tie existir — não é regressão.) Frequência de black-tie é ajustável por quantidade de peças, sem código.

## Como consultar a prod (read-only)

Mesmo padrão do 002 (memória `prompt-catalog-variety-gaps`): `ssh contabo` → `python3` lê o env do container Express (`docker ps | grep marv90lu59ix8894wbjzqaqe`) pra `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` → `auth-with-password` na coleção `users` → bate **direto no container** `http://10.0.1.8:8080` (evita o Cloudflare 1010; sem node no contabo, por isso python). Já pronto: `scripts/measure-variety.py` (relatório supply vs saída).

## Notas de import reusáveis (do 002)

- **Cloudflare 1010:** o PB de prod é Cloudflare-proxied; cliente não-browser é bloqueado. Bata direto no container (`http://10.0.1.8:8080` do contabo) ou mande `User-Agent` de browser.
- **Sem node no contabo** (só python3); creds só existem lá (env do container Express). Por isso o importador é python.
- **O reviewer (role=admin) PODE criar/editar `outfits`/`posting_slots`** — regra de create aceita usuário autenticado admin, não precisou de superuser (confirmado no import do 002; vale re-confirmar pra `posting_slots`).
- **Campos de outfit** (do `generate-outfits-batch.js` + amostra prod): obrigatórios `outfit_code`, `outfit_description`, `archetype`, `dress_code`; opcionais `style`, `color_palette`; `status='active'`. Descrições em **português**.
