# 009 — Importar os prompts campeões do colega para o padrão da casa

_Design aprovado em 2026-07-31. Metodologia: superpowers (ver `planning-methodology-decision`)._

## Problema

O colega cedeu 4 arquivos com **2000 prompts comprovados** (`docs/COPIAR_*.md`):

| Arquivo | Qtd | Tem fala? | Tipo |
|---|---|---|---|
| `COPIAR_500_PROMPTS_VIDEO_CAMPEOES_SEM_MAO_2026-07-25.md` | 500 | sim | vídeo |
| `COPIAR_500_PROMPTS_VIDEO_CLOSEUP_ATLETICO_ROMANTICO_2026-07-24.md` | 500 | sim | vídeo |
| `COPIAR_500_PROMPTS_VIDEO_CONCORRENTE_FALAS_2026-07-26.md` | 500 | sim | vídeo |
| `COPIAR_500_PROMPTS_IMAGEM_VIRAL_FE_CORACAO_2026-07-13.md` | 500 | não | imagem |

Cada item de vídeo tem `💬 FALA DE 7S` (espanhol) + `🎨 PROMPT` (parágrafo monolítico em inglês
pro Veo3). Os de imagem têm só o `🎨 PROMPT`.

Eles não servem como estão: a operação do Alex consome os **3 artefatos por dia** que a Fila de
Produção exporta (`videos-DATA.md`, `legenda-DATA.json`, `videos-DATA.json`), amarrados pelo
código único `c_<id>` que casa MP4 ↔ manifest ↔ registro. Um `.md` solto de 500 prompts não
entra nesse fluxo.

**Objetivo:** os prompts do colega saírem pelos mesmos botões, no mesmo formato, em lotes por
dia — como se tivessem passado pelo motor.

## Decisões (tomadas pelo Alex no brainstorming)

| # | Decisão | Escolha |
|---|---|---|
| D-1 | Destino | **Fila de Produção** — gravar como prompts prontos no PocketBase, sem passar pelo motor. Os botões de export existentes fazem o resto. |
| D-2 | Legenda | **Da própria fala + hashtags do sistema.** A fala já traz gancho + CTA de palavra-chave ("Comenta AMÉN"), que é o padrão dessas páginas. |
| D-3 | Identidade | **Rotear por afinidade, texto intacto.** Não se reescreve o prompt do colega; escolhe-se a página cujo arquétipo combina com a cena. |
| D-4 | Ritmo | **Substituem a geração do motor** — grade cheia no período. |
| D-5 | Páginas | **Só as 8 que produzem de fato** (as 3 paradas ficam de fora). |

## Escopo

**Dentro:** parse dos 4 arquivos, fatiamento em blocos, roteamento página+slot, agendamento por
dia, gravação em `generated_prompts` e `image_prompts`, primeiro em staging e depois em prod.

**Fora:** qualquer mudança no app (`src/`, `api/`), no motor, ou nos exports. Este plano é
100% dado — nenhum deploy.

## Arquitetura

Um script Python offline, no padrão dos `import-*.py` que já existem no repo, em duas fases
separadas por um artefato revisável:

```
docs/COPIAR_*.md
      │
      ▼  fase 1 (pura, sem rede)
scripts/import-colleague-prompts.py --build
      │
      ▼
docs/plans/009-import-colega.draft.json   ← revisável, commitado, é o "contrato"
      │
      ▼  fase 2 (só POST)
scripts/import-colleague-prompts.py --push --env staging|prod
      │
      ▼
PocketBase: generated_prompts (1500) + image_prompts (500)
      │
      ▼
Fila de Produção → botões MD-vídeos / JSON-legenda / JSON-vídeos (inalterados)
```

O `.draft.json` no meio é o que torna isso auditável: dá pra conferir 1 dia inteiro antes de
qualquer escrita, e é a mesma coisa que vai pro staging e pro prod (nada é re-sorteado entre
os dois).

### Fase 1 — parse

Regex por item: `\[PROMPT (\d+)\]` → `💬 FALA DE 7S: "(.*)"` → `🎨 PROMPT: (.*)`. O arquivo
`CONCORRENTE_FALAS` ainda traz a tag `— [❤️ CONEXÃO]` / `— [🔥 PROVOCAÇÃO]` no cabeçalho do
item, que é capturada quando existe.

**Contagem esperada: 2000 itens** (500 por arquivo). Divergência = erro fatal, não warning.

### Fase 2 — fatiar sem reescrever

O padrão da casa é em blocos rotulados; o do colega é um parágrafo só. O corte é por âncoras
de texto, **verificadas em 2000/2000 prompts** (case-insensitive):

| Bloco do padrão | Fatia | Âncora |
|---|---|---|
| `**persona:**` | início → `never CGI.` | `never CGI` |
| `**cenario:**` | o lugar (resto da frase do `Wearing`) | vírgula após o traje |
| `**wardrobe:**` | `Wearing X` | `wearing` |
| `**fala:**` | a `💬 FALA DE 7S` (vídeo) | — |
| `**technical_specifications:**` | enquadramento + DOF + luz + 4k + iPhone | `shallow depth of field` |
| `**negative_rules:**` | `absolutely NO readable text…` + `Never CGI, hands…` | `absolutely NO readable text` |

**Invariante obrigatória (verificada por teste):** concatenar os blocos de volta, na ordem,
devolve o texto original do colega **caractere por caractere**. É fatia, não reescrita. Um
prompt que viole isso é rejeitado, não "consertado".

As âncoras da tabela valem para os 4 arquivos, mas cada arquivo é gerado de um template
próprio e a frase exata em volta da âncora varia — então o slicer tem uma variante por
arquivo, todas apoiadas nas mesmas âncoras. Item que não bate nas âncoras do seu arquivo vai
inteiro pro bloco `persona` e entra na lista de exceções do relatório. **Meta: zero exceções.**

O `final_prompt` gravado é a remontagem em markdown com os rótulos do padrão
(`# Prompt Veo3 — …`, `**persona:**`, `**cenario:**`, …), que é o que `parsePromptBlocks()`
lê pra montar o `JSON-vídeos`. Sem isso o JSON sai com os campos vazios.

### Fase 3 — rotear

**Página (por afinidade de cena).** As 8 páginas em produção e seus arquétipos:

| Página | Arquétipo | Pistas de cena que atraem |
|---|---|---|
| 40+ y Buscando Amor | magnata | penthouse, resort, yacht, infinity pool, luxury lounge, Chesterfield |
| Relaciones para mayores de 40 años | medico | hospital, clinic, scrubs, consultório |
| Renacimientos románticos 40+ | vinhateiro | vineyard, wine cellar, barrel, adega |
| Cartas de un Caballero | escritor | library, study, desk, books, manuscript |
| Para Mujeres que Merecen Más | chef | kitchen, restaurant, chef, cooking |
| Lo Que Un Hombre Siente y No Dice | musico | studio, piano, guitar, vinyl |
| Mensajes de un Hombre Real | carpinteiro | workshop, wood, sawdust, tools |
| Amores que Renacen 40+ | arquiteto | drafting, blueprint, loft, atelier |

A afinidade é **preferência, não regra rígida** — cada página tem cota fixa de 5/dia. O
agendador é guloso: percorre os prompts ordenados por força de afinidade, coloca cada um na
página preferida enquanto houver cota, e o excedente (mais os sem match, que são maioria: cenas
genéricas de sala/janela/varanda) vai pra página com mais cota livre. Resultado: cotas exatas,
com o máximo de coerência possível.

**Slot (por tom da fala).** Os 5 `posting_slots` já carregam `emotion_categories`:

| Slot | Categorias cadastradas | Pistas na fala |
|---|---|---|
| 08:00 | conexão emocional, vulnerabilidade | Dios, fé, perdón, gratitud |
| 11:00 | curiosidade, pergunta direta | pergunta (`¿…?`), "dime", "responde" |
| 14:00 | conexão emocional, romance, nostalgia | recuerdo, extraño, "aprendí" |
| 17:00 | romance, sedução leve | amor, corazón, "mi amor" |
| 20:00 | sedução leve, romance | tag `🔥 PROVOCAÇÃO`, mirada, calma, tensão |

Mesma lógica gulosa: 1 prompt por slot por página por dia. `post_slot` gravado como `HH:MM#N`
(o `#N` é a sequência dentro do slot, como o motor já faz).

### Fase 4 — agendar

Início: **2026-08-01**. A fila de prod hoje vai só até 31/07 e não há nada agendado pro futuro
— **zero colisão** (verificado).

| | Por dia | Total | Período |
|---|---|---|---|
| Vídeo | 8 páginas × 5 slots = **40** | 1500 | 01/08 → **07/09** (38 dias; último dia com 20) |
| Imagem | 8 páginas × 4 slots `photo` = **32** | 500 | 01/08 → **16/08** (16 dias; último dia com 20) |

Os 500 prompts de imagem são todos retrato fotográfico sem texto → `image_kind = photo`. O
slot `19:30 quote` não recebe nada deste lote (quote precisa de overlay, que estes prompts não
têm).

### Fase 5 — gravar

**`generated_prompts`** (1500 registros):

| Campo | Valor |
|---|---|
| `page_id`, `persona_id` | da página roteada |
| `final_prompt` | markdown remontado (blocos do padrão) |
| `caption` | fala do colega + `\n\n.\n.\n.\n` + hashtags do sistema (D-2) |
| `post_slot` | `HH:MM#N` |
| `production_date` | data agendada |
| `status` | `pending` |
| `owner` | Alex |
| `notes` | `import:colega-2026-07-31` ← chave de rollback |
| `scenario_id`, `speech_id`, `outfit_id`, `technical_id` | **vazios** — são prompts externos, não recombinados |

**`image_prompts`** (500): `page_id`, `prompt`, `caption` (templates da fila de imagem, já que
não há fala), `title`, `code` (`IMG-C-<n>`), `image_kind=photo`, `production_date`,
`status=generated`. ⚠️ Esta coleção **não tem campo `notes`** — a chave de rollback dela é o
prefixo `IMG-C-` no `code`, que nenhum registro do motor usa (o motor gera `IMG-P-…`).

Relações vazias são intencionais e não quebram nada: o `JSON-vídeos` lê os blocos do
`final_prompt` (texto congelado), não das relações — só `persona` é re-derivada da relação,
com fallback pro bloco do texto (`ProductionQueue.jsx:542`), que é exatamente o caminho que
estes registros vão usar.

## Como isso vira o resultado final

Nenhum passo novo pro Alex. Abrir a Fila, filtrar `2026-08-05`, clicar nos 3 botões de sempre:

- `videos-2026-08-05.md` — instrução do agente + `código: c_<id>` + `# 08:00 - Prompt 1` + blocos
- `legenda-2026-08-05.json` — `{code, page, title, caption, datetime, type:'reel', ai:1}`
- `videos-2026-08-05.json` — `{codigo, titulo, persona, cenario, wardrobe, speech, technical, negative}`

Idêntico ao que sai hoje. O `código` é o `c_<id>` real do PocketBase, então o casamento
MP4 ↔ manifest continua funcionando sem gambiarra.

## Verificação

1. **Invariante do fatiamento** — remontar os blocos devolve o texto original em 2000/2000. Teste roda antes de qualquer POST.
2. **Contagens** — 1500 vídeo + 500 imagem; nenhum dia de vídeo com ≠40 (exceto o último, 20); nenhuma página/slot/dia com mais de 1.
3. **Um dia de ponta a ponta em staging** — importar, abrir a Fila filtrando 01/08, baixar os 3 arquivos e conferir: `JSON-vídeos` com os 8 campos preenchidos (nenhum vazio por falha de parse), `JSON-legenda` com caption e title, `MD-vídeos` com o `código:` no topo de cada bloco.
4. **Amostra de olho** — 5 prompts aleatórios comparados lado a lado com o `.md` original.
5. Só então prod.

## Rollback

Vídeo: todo registro leva `notes = import:colega-2026-07-31`. Imagem: `code` começa com
`IMG-C-`. Desfazer é filtrar por isso e deletar — em staging ou prod, sem tocar em nada que o
motor gerou. Nenhum deploy envolvido, então não há o que reverter no app.

## Riscos

| Risco | Mitigação |
|---|---|
| Fatiamento erra e o `JSON-vídeos` sai com campos vazios | Invariante de remontagem + verificação de 1 dia completo em staging antes do prod |
| Páginas passam a mostrar homens de tipos variados | Aceito por decisão (D-3); o roteamento por afinidade reduz, não elimina. É a natureza de reusar prompt de terceiro. |
| Legenda repete o texto falado no vídeo | Aceito por decisão (D-2) — é o padrão dessas páginas, e o CTA campeão vem junto |
| Escrita em massa no PB de prod | Staging primeiro; chave de rollback em `notes`; sem deploy |
| 38 dias de fila sem passar pelo revisor de IA | Os prompts já são comprovados na operação do colega; o revisor existe pra saída do motor, não pra material curado |
