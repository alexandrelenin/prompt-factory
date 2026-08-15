# PF-7 — videos-*.json: a "bomba de manifesto" no Drive — handoff

**Tarefa:** PF-7 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100% → yesbot
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO** (`docs/plans/PF7-bomba-manifesto.plan.md`).

---

## 1. Contexto verificado (15/08 — código real dos dois lados)

O prompt-factory gera **três** arquivos por dia:
- `legenda-<data>.json` — **o manifesto do autopost** (schema: `code, page, title, caption,
  datetime, type, ai` — casa 8/8 com `ManifestRow` do yesbot)
- `videos-<data>.json` — insumo do Veo3 (chaves em PORTUGUÊS: `codigo, titulo, persona, cenario,
  wardrobe, speech, technical, negative`)
- `image-prompts-<data>.json` — insumo de imagem (schema próprio)

**O problema (yesbot, código real):**
`listManifests()` (`~/projects/yesbot/src/lib/drive.ts:90-95`) trata **QUALQUER `.json` ou `.csv`**
da pasta do Drive como manifesto candidato. Se o `videos-<data>.json` cair na pasta:
- `coerceRow()` (`manifest.ts:64-87`) não acha `code`/`file`/`page`/`datetime` (as chaves são
  `codigo`/`titulo`/... em português)
- **descarta TODAS as linhas**, grava `parse_error`, move o arquivo para `_Erros`
- não corrompe dados, mas é ruído garantido e o arquivo some da pasta de trabalho

**Gatilho real:** o fluxo de exportação do prompt-factory (ProductionQueue/ImageStudio) baixa
tudo para a mesma pasta do Drive que o autopost monitora. Um clique errado no botão de export
(ou automação futura) coloca o arquivo errado no lugar errado.

## 2. O objetivo

Garantir que `videos-*.json` (e `image-prompts-*.json`) NUNCA sejam interpretados como manifesto
— por regra operacional e/ou por filtro de schema.

## 3. Escopo do plano (avaliar e recomendar)

1. **Filtro de schema no yesbot** (`manifest.ts` ou `drive.ts`): aceitar como manifesto só
   arquivos com pelo menos um dos campos-chave do manifesto (`code` OU `file` OU `page`) na
   primeira linha/parse — rejeitar com log claro ("não é manifesto: chaves em português?").
   Impacto: protege contra erro humano E automação futura. Custo: baixo, no yesbot.
2. **Regra operacional + convenção de pasta:** os arquivos de insumo (videos/image-prompts) têm
   pasta própria (ex: `_Insumos/` ou fora da pasta monitorada). Documentar no MASTER_PLAN/handoff.
3. **Nome do arquivo:** prefixar insumos com algo que o filtro ignore (ex: `insumo-`)? — avaliar
   se é necessário dado o filtro (1).
4. Testes: `manifest.test.mts` — caso novo: arquivo com chaves portuguesas → parse_error claro e
   NÃO terminal; arquivo manifesto legítimo continua passando.

## 4. Restrições duras

- O manifesto `legenda-*.json` NÃO pode mudar de schema (autopost em produção depende dele —
   kill-switch D10 OFF, caminho antigo ativo).
- Só PATCH no PB, nada de wipe. Não tocar em outras PF.
- Deploy do yesbot: só via fluxo normal (staging → aprovação Alex → prod), nunca direto.

## 5. Entregável do PLANO

- [ ] `docs/plans/PF7-bomba-manifesto.plan.md`: filtro proposto (arquivo/linha), regra de pasta,
  testes, ordem, riscos, verificação em staging.

## 6. Ponteiros

| O quê | Onde |
|---|---|
| listManifests (aceita qualquer .json) | `~/projects/yesbot/src/lib/drive.ts:90-95` |
| coerceRow (schema do manifesto) | `~/projects/yesbot/src/lib/manifest.ts:64-87` |
| ManifestRow / MANIFEST_FIELDS | `~/projects/yesbot/src/lib/manifest.ts` (interface + const) |
| JSON-vídeos (chaves pt) | `~/projects/prompt-factory/src/lib/exportUtils.js:301-311` (`buildVideosJson`) |
| JSON-legenda (manifesto) | `~/projects/prompt-factory/src/pages/ProductionQueue.jsx:516-529` (`exportJson`) |
| Risco documentado | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §2.3 Risco 2 |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
