# 003 — Roupas black-tie · rascunho para revisão

_Criado: 2026-07-18. Handoff auto-contido — dá pra limpar o contexto e retomar só com este arquivo + a memória `prompt-catalog-variety-gaps`. Segue o espírito do `002-family-scenarios.md`._

> **Rascunho para o Alex revisar.** Nada foi escrito em prod. Diferente do 002, aqui a dependência de mecânica **NÃO está limpa** — precisa de uma decisão sua (qual slot dispara black-tie) antes de gerar o `.draft.json` import-ready. Leia a seção "⚠️ Dependência crítica" antes de aprovar qualquer coisa.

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

### O que destrava (a decisão que é sua)

Pra black-tie ser selecionado de forma **determinística**, precisa existir um `posting_slot` com **`formality='black-tie'`** (aí o filtro exato fecha o pool em black-tie). Opções:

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

## Próximos passos

1. ⬜ **Você decide o trigger de slot:** Opção A (retag 20:00→black-tie + fold formal) vs Opção B (+1 slot 21:30) vs adiar. **Sem isso, black-tie não sai** — não adianta só cadastrar roupa.
2. ⬜ **Gerar o `003-black-tie-outfits.draft.json`** import-ready (11 outfits, descrições completas em PT) — follow-up depois do passo 1.
3. ⬜ **Importar em prod** (precisa aprovação; escreve na prod). Reaproveitar o padrão do `scripts/import-scenarios.py` num `import-outfits.py` (mesma realidade de rede/creds — ver notas). Se Opção A: também um `PATCH` no slot 20:00 (`formality=black-tie`) e nos 10 outfits formal (`dress_code=black-tie`).
4. ⬜ **Gerar lote de teste** e conferir black-tie saindo no `final_prompt` (às 20:00).
5. ⬜ **Re-medir** com `scripts/measure-variety.py` e confirmar black-tie subindo de 0.

## Como consultar a prod (read-only)

Mesmo padrão do 002 (memória `prompt-catalog-variety-gaps`): `ssh contabo` → `python3` lê o env do container Express (`docker ps | grep marv90lu59ix8894wbjzqaqe`) pra `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` → `auth-with-password` na coleção `users` → bate **direto no container** `http://10.0.1.8:8080` (evita o Cloudflare 1010; sem node no contabo, por isso python). Já pronto: `scripts/measure-variety.py` (relatório supply vs saída).

## Notas de import reusáveis (do 002)

- **Cloudflare 1010:** o PB de prod é Cloudflare-proxied; cliente não-browser é bloqueado. Bata direto no container (`http://10.0.1.8:8080` do contabo) ou mande `User-Agent` de browser.
- **Sem node no contabo** (só python3); creds só existem lá (env do container Express). Por isso o importador é python.
- **O reviewer (role=admin) PODE criar/editar `outfits`/`posting_slots`** — regra de create aceita usuário autenticado admin, não precisou de superuser (confirmado no import do 002; vale re-confirmar pra `posting_slots`).
- **Campos de outfit** (do `generate-outfits-batch.js` + amostra prod): obrigatórios `outfit_code`, `outfit_description`, `archetype`, `dress_code`; opcionais `style`, `color_palette`; `status='active'`. Descrições em **português**.
