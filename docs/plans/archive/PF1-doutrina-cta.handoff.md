# PF-1 — Doutrina de CTA: 1 ação por CTA, baixo esforço — handoff

**Tarefa:** PF-1 do MASTER_PLAN (brain) · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra no painel.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO.** Não edite código ainda. O plano deve ser um
> documento (ex: `docs/plans/PF1-doutrina-cta.plan.md`) com: mudanças exatas (arquivo/linha/
> conteúdo novo), riscos, ordem de execução, teste, e o que NÃO fazer. Alex aprova antes de codar.

---

## 1. Contexto verificado (15/08, código real — não confiar só em doc)

O prompt-factory (nosso, Contabo) é um catálogo combinatório + motor de montagem de prompts Veo3
e legendas. O objetivo do funil é **comentário e seguidor** (comentário = contato; o contato vira
DM). A legenda impulsiona comentário.

O parceiro Weuker roda o **mesmo motor** (bifurcado em maio) e **fatura alto**. O estudo dos
vídeos/legendas dele (12/08, verificado de novo em 15/08) destilou uma doutrina de CTA medida
em +62.000 comentários analisados. O nosso motor **contradiz essa doutrina em 2 lugares**.

## 2. O problema (3 pontos)

### 2.1 CAPTIONS_FACTORY pede CTA multi-ação — o que a doutrina proíbe

`api/server.js:449-457` (nosso, prod):

```
REGLAS:
- Hook emocional: máximo 1 línea, debe atrapar en 1 segundo, incluir emoji
- CTA: máximo 1 línea, pregunta o invitación a comentar/guardar/compartir, incluir emoji
- Hashtags: 5-8 hashtags relevantes separados por espacio
- Tono: íntimo, cálido, provocador, auténtico
- La legenda debe COMPLEMENTAR la frase del video, NO repetirla
- Varía el estilo: preguntas, confesiones, retos, reflexiones
```

"comentar/guardar/compartir" = **3 ações concorrentes**. A doutrina do Weuker (medida):
**UMA ação por CTA** — pedir várias coisas reduz a ação. "NUNCA pidas guardar/compartir/seguir
al mismo tiempo".

### 2.2 Templates de piso (sem IA) fazem o mesmo

`src/lib/promptEngine.js:23-75` — `captionTemplates` (8 categorias × 5-6 templates). Exemplos
multi-ação:
- `'Guarda este video y mañana te cuento más. 📌'` (save + promessa)
- `'Comparte con alguien que necesita escuchar esto.'` (share)
- `'Etiqueta a esa amiga que necesita esto hoy.'` (tag)
- `'Guarda esto para recordarlo cuando lo necesites 📌'` (save)

A doutrina: CTA = **pedido direto de comentário**, baixo esforço (1-3 palavras ou 1 emoji),
termo de carinho + 👇 + 1-2 emojis quentes. Distribuição medida dos 40 CTAs dele: ~40% comentário
aberto, ~18% reação 1 clique, ~11% share, ~5% save, zero link/venda. Comentário é o objetivo #1.

### 2.3 cta_type='experiencia' é o "assassino de comentário" medido

`api/server.js:145`: `VALID_CTA_TYPES = ['pergunta_ab', 'opiniao_direta', 'experiencia', 'desafio']`
e o SPEECHES_FACTORY (`server.js:260-296`) instrui:

```
- experiencia: invita a compartir experiencia personal ("¿Alguna vez sentiste...?")
```

A doutrina do Weuker: **PROHIBIDO** "cuéntame tu historia", "comparte tu experiencia" ou qualquer
resposta longa — **"eso MATA los comentarios"**. Resposta esperada: 1-3 palavras MÁXIMO.
O nosso enum gera exatamente o formato proibido. (GAP 8 do estudo 06.)

## 3. Doutrina alvo (o que copiar do Weuker — texto dele, verificado)

Do system prompt de generate-captions dele (`03-prompts-e-anotacoes.md:720-747`, transcrição
integral do server.js dele):

- **OBJETIVO PRINCIPAL: MAXIMIZAR COMENTARIOS. El CTA es lo más importante de la legenda.**
- Estilo do CTA: íntimo, cálido, DIRETO, como falando a UMA só mulher ao ouvido. Pede
  EXPLICITAMENTE comentário, tom carinhoso/parasocial.
- Termo de carinho em CADA CTA, variando: "mi amor", "mi vida", "mi reina", "preciosa",
  "mi cielo", "hermosa", "mi bella".
- Pede diretamente comentar, variando: "deja tu comentario aquí", "comenta algo bonito aquí",
  "quiero leer tu comentario", "quiero verte en los comentarios", "escríbeme algo aquí",
  "déjame un comentario".
- SEMPRE 👇 + 1-2 emojis quentes (😘 ❤️ 💋 😏 ✨ 🥰).
- **CTA: UNA SOLA acción → COMENTAR. NUNCA pidas guardar/compartir/seguir al mismo tiempo.**
- **El CTA debe ser de BAJO ESFUERZO: responder en 1 a 3 palabras o 1 emoji.**
- **PROHIBIDO: "cuéntame tu historia", "comparte tu experiencia" o respuesta larga (MATAN los
  comentarios).**
- Hook emocional: máx 1 linha, atrai em 1s, com emoji.
- Hashtags: 5-8, separados por espaço.
- "La legenda debe COMPLEMENTAR la frase del video, NO repetirla" (mantém o nosso).

## 4. Escopo da PF-1 (o que o plano deve cobrir)

1. **`ai_prompts` no PocketBase (produção, SEM deploy de código):** a coleção `ai_prompts` tem
   registros editáveis (key `captions`) com cache de 60s no Express — o override vence o
   `CAPTIONS_FACTORY` de fábrica (`getSystemPrompt`, server.js:832-838). Verificar se os 5
   registros têm `content == default_content` (em 12/08 sim) e como editar via admin UI ou API.
   O plano deve incluir o NOVO texto do system prompt de captions na íntegra.
2. **`src/lib/promptEngine.js` — `captionTemplates` + `generateCaption()`:** reescrever os CTAs
   dos templates de piso para 1 ação por CTA (comentário, baixo esforço). Considerar:
   - manter `CAPTION_FROM_SPEECH_TEXT = true` (fala como gancho, plano 010 — não é esta tarefa
     reverter; PF-10 decide a hipótese)
   - o `generateCaption` já usa seed estável por speech; manter determinismo
   - a saída tem formato `hook\n\ncta\n\n.\n.\n.\n<hashtags>` (não quebrar)
3. **`api/server.js` — `VALID_CTA_TYPES` + `SPEECHES_FACTORY`:** decidir e planejar:
   - aposentar `cta_type='experiencia'` (ou marcar deprecado) — o texto instrui o formato proibido
   - adicionar `commentFocus` (o MODO FOCO EN COMENTARIOS do Weuker, 6 formatos de gatilho de
     baixo esforço) — ver `03-prompts-e-anotacoes.md:654-672` para o texto integral
   - ⚠️ checar impacto: `cta_type` é usado onde? (schema de saída json_schema, validação
     pós-parse linha 156, e filtros). Mudar enum exige atualizar o json_schema do speeches_batch.
   - ⚠️ falas já existentes no PB com `cta_type='experiencia'` não quebram? (validação só roda na
     geração, não na leitura — confirmar no plano)

## 5. Restrições duras (do MASTER_PLAN e handoffs)

- **Só PATCH in place no PocketBase. NUNCA `--wipe` + reimport** — ids `c_<id>` são
  compartilhados com o autopost (legenda-*.json já exportados).
- Não tocar em outras PF (2,3,4,5...) — escopo estrito desta tarefa.
- Rodar `npm run build && npm run test` (431 testes no yesbot, suíte do prompt-factory via
  `npm run test`) — o plano deve listar os testes que cobrem caption/CTA
  (`src/lib/__tests__/generateCaption.test.js` existe; conferir cobertura).
- `CAPTION_FROM_SPEECH_TEXT` NÃO muda nesta tarefa (PF-10 decide).
- Nada de produção: deploy e edição no PB só após Alex aprovar o plano E o código.

## 6. Entregáveis do PLANO (o que você devolve)

- [ ] Documento `docs/plans/PF1-doutrina-cta.plan.md` com:
  - diff proposto: novo texto de `ai_prompts.captions` (íntegra), novos CTAs dos templates de
    piso (todos os 8 grupos), mudança do enum/cta_type + texto do commentFocus
  - ordem de execução (o que é PB-only vs código)
  - testes que serão afetados/adicionados
  - riscos e o que NÃO fazer
  - como verificar em staging antes de prod (staging em druska: `staging-prompt-factory-pb.readclarito.com`)
- [ ] Nenhuma alteração de código ainda — só o documento.

## 7. Ponteiros

| O quê | Onde |
|---|---|
| MASTER_PLAN (controle PF + visão geral) | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |
| CAPTIONS_FACTORY atual | `api/server.js:449-457` (nosso, prod) |
| SPEECHES_FACTORY + cta_type | `api/server.js:260-296`, `:145` |
| VALID_CTA_TYPES / validação pós-parse | `api/server.js:145`, `:152-160` |
| Templates de piso (multi-ação) | `src/lib/promptEngine.js:23-75` |
| generateCaption / CAPTION_FROM_SPEECH_TEXT | `src/lib/promptEngine.js:101-135` |
| getSystemPrompt / ai_prompts | `api/server.js:832-838` |
| Doutrina do Weuker (transcrição integral) | `~/projects/weuker/yesmidia/estudo/03-prompts-e-anotacoes.md:720-747` (captions), `:654-672` (commentFocus) |
| GAP 8/9 (contradição documentada) | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §7.8-7.9 |
| Estoque de falas (520 fé + 2.930 totais) | PB prod, coleção `speeches` (não alterar aqui) |
| PB prod (admin UI) | `https://prompt-factory-pb.readclarito.com/_/` |
| PB staging | `https://staging-prompt-factory-pb.readclarito.com/_/` |

**Devolva o plano e pare.** Alex revisa e despacha a execução.
