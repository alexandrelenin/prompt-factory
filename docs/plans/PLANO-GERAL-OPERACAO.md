# Plano geral da operação — mapa único e trilhas paralelas

**Data:** 2026-08-21 · **Nível:** programa (acima dos planos de repo).
**Por que existe:** o trabalho atravessa **quatro repos** e três hosts. Sem um plano deste nível,
cada frente vira um plano solto, o mesmo débito é redescoberto em três lugares e ninguém sabe o que
pode andar em paralelo.

> **Onde este arquivo mora, e por quanto tempo.** Ele é conteúdo de operação, não de
> prompt-factory — está aqui porque é o repo em que estamos. Quando o **mega brain** existir
> (decisão do Alex, 21/08), ele muda para lá. Até então, **este é o documento de topo**.

> **Como se relaciona com os planos de detalhe:** este documento define **trilhas, dependências e
> ordem**. O passo a passo executável mora nos planos de cada trilha — hoje, principalmente
> `PLANO-LEAD-E-LEGENDA.md`. Nada é duplicado: se um número ou tarefa aparece nos dois, o plano de
> detalhe é que manda.

---

## 1. O mapa

```
                    ┌──────────────── prompt-factory ────────────────┐
                    │  gera prompt + legenda · PocketBase · React    │
                    └───────────────────────┬───────────────────────┘
                                            │ legenda-<data>.json  (download + Drive, À MÃO)
                                            ▼
   vídeo (Veo3/Flow) ──► HIGIENIZAÇÃO ──► autopost (yesbot) ──► FACEBOOK (8 páginas, reel)
                          morgana            PM2 · MariaDB              │
                          ffmpeg+exiftool                               │ comentário
                                                                        ▼
                                                            comment→DM (yesbot)  ── 10.478 leads/ago
                                                                        │ link
                                                                        ▼
                                                        ROTADOR (historiaclara.com)
                                                        8.411 cliques · 10 slugs · 35 destinos
                                                                        │
                                                                        ▼
                                                        AUTOBLOG (WordPress)  ⏸ pausado desde mai
```

| Peça | Repo | Onde roda | Estado |
|---|---|---|---|
| **prompt-factory** | `~/projects/prompt-factory` | Contabo (prod) + druska (staging) | ativo; app de geração **parado por decisão de teste** |
| **higienizador** | `yesbot/scripts/higienizar.sh` | **morgana** | funciona; 102 vídeos / 0 falhas em três rodadas até 22/08; **sem automação** |
| **yesbot** | `~/projects/yesbot` | `82.197.65.46` (PM2) | ativo; publica e faz a mensageria |
| **rotador** | `~/projects/yes/rotador` | Contabo | ativo; protege o destino, encurta, mede tráfego |
| **autoblog** | `~/projects/autoblog` | druska (Coolify) | ⏸ geração pausada desde mai/2026 |

**Os dois elos partidos do funil**, ambos por diferença de identificador:

1. **post ↔ legenda** — a publicação grava o `video_id` do reel; o webhook de comentário reporta o
   `story_id`. **0 casamentos em 19.154 logs de comentário de agosto** (376 posts distintos), sobre
   1.139 publicados. → Trilha **T1**
2. **arquivo ↔ origem** — **492 dos 1.139** arquivos publicados não carregam o `c_<id>`, e desses
   só 40 trazem qualquer marca do higienizador: 452 são `NNN_hash_hash.mp4`, **sem origem
   rastreável**. → Trilha **T2**

> Números remedidos em 22/08 e provados linha a linha em [`../ESTADO.md`](../ESTADO.md).

---

## 2. As trilhas

Cada trilha tem dono (repo), pré-requisito e o que entrega. **Sete trilhas; cinco podem começar
hoje, ao mesmo tempo.**

| # | Trilha | Repos | Começa | Entrega |
|---|---|---|---|---|
| **T0** | Higiene e estado | todos | ✅ **feita 22/08** | `docs/ESTADO.md` (fonte única, com prova por linha), 36 docs superadas no `archive/`, índice novo, todos 29/30 fechados, branches limpas |
| **T1** | Atribuição: do post ao lead | yesbot + PF | **agora** | "esta legenda deu quantos leads", com janela D+7/D+14 |
| **T2** | Identidade de arquivo por hash | higienizador + yesbot | **spec primeiro** | cadeia de custódia do arquivo original ao lead |
| **T3** | Interface entre os repos (legenda fora do JSON) | PF + yesbot | **spec primeiro** | fim do transporte manual; mata a PF-7 na raiz |
| **T4a** | Encanamento da doutrina de legenda | PF | **agora** | doutrina em fonte única, **trocável** |
| **T4b** | Calibração medida da legenda | PF | 🔒 **gate: T1** | forma e CTA decididos por lead, não por opinião |
| **T5** | Imagens no ar | PF + yesbot | depende de **T3** | primeiro post de foto; convite ao grupo só nela |
| **T6** | Débito do yesbot como produto | yesbot | **agora** | bug do retry de Reel, `/data-deletion`, promoções pendentes |
| **T7** | Funil de saída | rotador + autoblog | **agora** | `sub` no broadcast, `feat/ingest-rotador`, cadência do autoblog |

### Dependências (o que trava o quê)

```
T0 ─────────────────────────────────────────────►  (não trava ninguém; só reduz ruído)

T1 ──────────────────────────────┬──────────────►  T4b   (gate: ≥200 posts medidos)
                                 │
T2 ──── amplia a cobertura de ───┘                        (T2 resolve os 492 sem c_<id>)

T3 ──────────────────────────────────────────────►  T5

T4a ─────────────────────────────────────────────►  T4b   (a fonte única precede a calibração)

T6, T7 ──────────────────────────────────────────►  (independentes)
```

**Caminho crítico:** `T1 → T4b`. É o único que responde à pergunta que abriu tudo isto — *qual
doutrina de legenda dá mais lead*. Todo o resto pode andar ao lado sem atrapalhar.

**T2 é paralela e não subordinada** — como o Alex apontou. Ela não bloqueia T1: T1 já fecha para os
647 posts com `c_<id>`. T2 **amplia** para os 1.139, e quanto antes entrar, maior a amostra que a
T4b vai ter.

⚠️ **Um cuidado de ordem, medido:** a T1 acrescenta uma coluna ao `yb_autopost_items`, e a branch
`fix/migration-order` do yesbot (não mergeada) conserta justamente a ordem `CREATE TABLE` antes de
`ADD COLUMN`. **Conferir essa branch antes do primeiro passo da T1.**

---

## 3. O que cada trilha precisa antes de começar

| Trilha | Precisa de | Estado |
|---|---|---|
| T0 | nada | ✅ **executada em 22/08** — ver o cabeçalho da Fase 0 em `PLANO-LEAD-E-LEGENDA.md` |
| T1 | aprovação para escrever no banco do yesbot | ✅ dada pelo Alex em 21/08 |
| **T2** | **spec** (classificada **Architectural**) | 🔜 a escrever |
| **T3** | **spec** (classificada **Architectural**) | 🔜 a escrever |
| T4a | nada | ✅ pronto — Fase 2, detalhe no plano arquivado da PF-10 |
| T4b | T1 medindo + T4a pronta | 🔒 travada |
| T5 | T3 + PF-9 (dois campos no export) | 🔒 |
| T6 | decisão de risco do Alex (é o host que manda DM real) | ❓ |
| T7 | decisão de cadência editorial do autoblog | ❓ |

---

## 4. Débito, por trilha

Todo item aberto do inventário tem trilha. **Nenhum item órfão.**

| Trilha | Débito que ela resolve |
|---|---|
| T0 | ✅ **tudo fechado em 22/08**: `main` pushada · `HANDOFF.md` e o estudo de legendas no `archive/` · todos 29/30 conferidos e fechados · `__pycache__` no `.gitignore` · 6 branches mergeadas apagadas |
| T1 | elo `video_id ≠ story_id` · P6 da esteira · A/B do plano 010 (retroativo) |
| T2 | higienizador sem hash · **452** arquivos sem origem rastreável (medido 22/08) · idempotência de verdade |
| T3 | **PF-7** (bomba de manifesto) · transporte manual do manifesto · P3 da esteira |
| T4a | doutrina em 4 cópias · trava de drift vermelha (só compara `hook`, nunca `cta`) |
| T4b | `HOOK_MAX` na régua errada · 45% dos CTAs violando a própria doutrina · 27% de legenda repetida |
| T5 | **PF-9** · zero imagens publicadas · convite ao grupo sem lugar seguro |
| T6 | retry de Reel com versão errada (**40/40**) · `/data-deletion` sem verificação · `template-staging` à frente do `master` · 6 branches |
| T7 | `sub` ausente no broadcast · autoblog `feat/ingest-rotador` (5 commits) · schedule pausado |
| **fora** | PF-5 (fé no vídeo), PF-8 (revisor), automação da higienização, 001 tag-gating, D1, click-through, G-2, MODEL-04 — **parqueados com motivo**, nenhum bloqueia trilha |

---

## 5. Conhecimento: onde ele mora (decisão de 21/08)

O `~/projects/brain` foi criado para centralizar, e a medição mostra o risco que o Alex levantou:

- **7 das 14** pastas de projeto têm **1 arquivo cada, todas paradas em 26/06** — criadas e
  abandonadas no mesmo dia.
- `shared/accounts/`, `shared/people/`, `shared/vendors/` estão **vazias**.
- Só 4 frentes estão vivas: yesbot (33 arquivos), jrnetwork (34), rotador (25),
  `domains/adsense-facebook` (48).

**Decisão:** ⏸ **não alimentar o brain agora.** O Alex vai criar um **mega brain** único para todos
os repos e agentes; investir no atual é trabalho que será jogado fora.

**O que fazer enquanto isso — e é o que já funciona:** o estado vive **dentro de cada repo**, ao
lado do código que o prova, no padrão `docs/ESTADO.md` do yesbot: *"a ÚNICA documentação de estado
válida … nada entra nesta tabela sem o comando que prova"*.

**Lição para o mega brain, tirada do que medimos:** o brain envelheceu onde **copiou** conteúdo, e
sobreviveu onde **apontou** para o repo vivo. O mega brain deve ser camada de **índice e ponteiro**
— cópia é o que produz o desatualizado.

---

## 6. Ordem sugerida (o que eu faria)

1. ~~**T0 agora**~~ — ✅ **feita em 22/08.** Era higiene, não mudou comportamento.
2. **T1 em seguida, sem esperar spec** — o plano dela já está escrito e aprovado.
3. **Spec da T2 e da T3 em paralelo com a T1** — as duas são Architectural e nenhuma depende da
   outra. Se for para escolher uma primeira, **T3**, porque mata a PF-7 (risco vivo) e destrava a
   T5; a T2 rende mais quando há mais posts medidos.
4. **T4a a qualquer momento** — não depende de nada e é pré-requisito da T4b.
5. **T6 e T7** entram quando o Alex decidir o risco (T6 mexe no host que manda DM real).

---

## Decisões pendentes do Alex

1. **T6** — quando mexer no yesbot como produto? O bug do retry de Reel está medido em 40/40
   publicações e o host é o de maior raio de explosão da esteira.
2. **T7** — cadência editorial do autoblog (pausado desde maio) e destino da branch
   `feat/ingest-rotador`.
3. **Ordem entre as specs T2 e T3** — recomendação acima é T3 primeiro, mas as duas podem ser
   escritas em paralelo.
4. **Mega brain** — quando existir, este documento e os `ESTADO.md` de cada repo passam a ser as
   fontes que ele indexa.
