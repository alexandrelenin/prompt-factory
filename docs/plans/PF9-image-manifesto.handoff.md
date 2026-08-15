# PF-9 — image-prompts-*.json: adicionar datetime/type (autopost de foto) — handoff

**Tarefa:** PF-9 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO** (`docs/plans/PF9-image-manifesto.plan.md`).

---

## 1. Contexto verificado (15/08 — código real)

O export de imagem do prompt-factory (`src/pages/ImageStudio.jsx:247-260`,
`handleExportImageJson`) emite:

```json
{
  "code": "c_<id>",
  "title": "…",
  "page": "<page_name>",
  "persona": "<persona_code>",
  "kind": "<image_kind>",
  "prompt": "…",
  "caption": "…",
  "production_date": "YYYY-MM-DD"   // date-only
}
```

**O contrato do autopost (yesbot, `manifest.ts:64-87`, `coerceRow`):**
- `datetime` é **OBRIGATÓRIO** — aceita só `YYYY-MM-DD[T ]HH:MM[:SS]` ou `DD/MM/YYYY HH:MM[:SS]`.
  O `production_date` date-only **é rejeitado** (nenhum regex casa sem hora) → linha cai com
  `datetime inválido`.
- `type` aceita `reel | photo`; ausente → cai em `inferPostType()` pela extensão/mime (foto ok,
  mas melhor explícito).
- `code` OU `file` — o `code` casa (prefixo `c_`).

**Hoje não morde** porque o fluxo de imagem é manual (as 580 imagens estão em
`image_prompts` e o autopost de foto nunca foi ativado) — mas o gap fecha o caminho para
autopost de foto, que é a direção natural depois da PF-5 (fé em imagem/vídeo).

## 2. O objetivo

`image-prompts-<data>.json` vira um manifesto VÁLIDO para o autopost de foto: campos
`datetime` (com hora) e `type: "photo"` (ou "reel" para vídeos de imagem?), sem quebrar o
consumo atual (o ImageStudio e os prompts de imagem).

## 3. Escopo do plano

1. Decidir a origem do `datetime` para imagens:
   - as `image_prompts` têm `production_date` (date-only) — de onde vem a HORA?
     (a) slot de imagem (ex: `image_slots` têm `horario`? verificar schema),
     (b) derivar dos horários padrão de postagem de foto,
     (c) campo novo `production_datetime` no PB (PATCH schema — coleção `image_prompts`).
   - Recomendar a opção que não exige migração de dados das 580 existentes (ou a mais barata).
2. `ImageStudio.jsx` — `handleExportImageJson`: adicionar `datetime` (formato ISO com hora,
   igual ao `legenda-*.json`: `YYYY-MM-DDTHH:MM`) e `type` (`'photo'`).
3. Alinhar com o contrato: `title` (gancho ¿…? — o autopost usa `titleHook`), `caption` (a
   legenda de imagem — as 500 de fé já estão corretas via plano 010).
4. Teste: o `manifest.test.mts` do yesbot tem o caso "contrato-alvo" — adicionar o caso
   equivalente para imagem (photo com datetime válido passa; date-only rejeita com log claro).
5. ⚠️ NÃO colocar o `image-prompts-*.json` na pasta monitorada do Drive até a PF-7 (filtro de
   schema) existir — senão vira bomba de manifesto (ver handoff PF-7). Ordem: PF-7 antes do
   uso real disto.

## 4. Restrições duras

- Só PATCH in place no PB; não reimportar as 580 imagens (ids `c_<id>` compartilhados).
- Não quebrar o export atual (ImageStudio usa `production_date` em outros lugares — checar).
- Nada de produção sem Alex aprovar plano E código. Staging (druska) para validar.

## 5. Entregável do PLANO

- [ ] `docs/plans/PF9-image-manifesto.plan.md`: origem do datetime (recomendada), diff do
  ImageStudio.jsx, mudança de schema (se houver), testes, ordem (depende da PF-7), riscos.

## 6. Ponteiros

| O quê | Onde |
|---|---|
| Export de imagem atual | `~/projects/prompt-factory/src/pages/ImageStudio.jsx:247-260` |
| Contrato do manifesto (datetime obrigatório) | `~/projects/yesbot/src/lib/manifest.ts:64-87` (coerceRow) + `normalizeManifestDatetime` |
| image_prompts (580 registros) | PB prod `image_prompts` |
| Risco 3 documentado | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §2.3 Risco 3 |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
