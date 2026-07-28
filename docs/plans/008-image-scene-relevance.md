# Prompts de imagem mais ligados à página — Spec de design

> **Status:** Design **APROVADO** (Alex, 2026-07-28). Plano de implementação será anexado via `superpowers:writing-plans`.
> **Origem:** feedback do Alex após um teste real — "as imagens eram nada relacionadas às páginas. Muitos velhos pintando quadros, coisa estranha."

---

## Problema (o que a investigação provou)

Debug sistemático dos dados e dos 80 prompts reais que o Alex gerou em prod (via superuser, on-host). **Não é bug de código** — o motor (`imageEngine.js`) casa cena/roupa por arquétipo corretamente e injeta a descrição física completa (nenhuma persona usa `@handle`; todas têm `appearance`). As queixas vêm de **conteúdo (seed de cenas)** + **estrutura do prompt**:

1. **"Velhos" = design proposital.** As 11 personas são "silver fox" 48–55 (detalhado no `appearance`). **Decisão do Alex: MANTER.** Fora de escopo.
2. **"Nada relacionado à página" = pools de cena fracos em 2 arquétipos.** O match funciona, mas o conteúdo varia:
   - **Fortes** (leem a profissão): `rancheiro` (curral/cavalos/celeiro), `capitao` (porto/veleiro/farol), `magnata` (penthouse/iate/boardroom), `chef` (cozinha/mercado/bistrô), `vinhateiro` (vinícola), `arquiteto` (estúdio/maquete), `musico` (jazz/vinil/violão), `carpinteiro` (oficina/marcenaria), `escritor` (máquina de escrever/biblioteca).
   - **Fracos:** `medico` (só 3/14 com pista: livros de medicina, pátio de hospital, consultório — e nenhuma saiu no teste) e `bombeiro` (só ~2/14: firehouse, red pickup; o resto é cozinha/varanda/parque/sala genéricos). Resultado: essas páginas parecem "um senhor qualquer".
3. **"Pintando quadros" = punhado de cenas que renderizam como arte.** `magnata → "Modern Art Gallery"` (telas emolduradas), `arquiteto → "Pinned Sketches Wall"` (esboços na parede), `escritor → "Paper-Strewn Desk"`. Homem maduro entre telas/desenhos → o modelo põe um pincel na mão.

## Decisões (do Alex)

| # | Decisão |
|---|---------|
| Idade das personas | **MANTER 48–55** (silver fox é o branding). Não tocar `personas`. |
| Força da profissão | **Pool misto por arquétipo**: ~7 âncora sutil + ~3 explícita + ~4 lifestyle pura (14 cenas). Mantém o clima warm/romântico do funil. |
| Cenas "artsy" | **Remover/reescrever** as que viram pintura/desenho. |
| Estrutura do prompt | **Mudar agora** (código), mesmo sem validação visual local — Alex aceitou o risco. |

## Escopo (preciso)

**Parte 1 — Reescrita de cenas (`image_scenes`, só dados):**
- **`medico`** e **`bombeiro`**: reescrever as ~8–10 cenas genéricas de cada um → âncora de profissão **mantendo warm/romântico** (ex.: médico *"warm home study, a stethoscope resting on open medical books beside a brass lamp, golden light"*; bombeiro *"a firefighter's turnout coat hung by the door of a cozy home, warm evening lamplight"*). Mira: ≥10/14 com pista clara, ~4 lifestyle preservadas.
- **De-artsy** (posando pra câmera, não criando arte): `magnata "Modern Art Gallery"`, `arquiteto "Pinned Sketches Wall"`, e revisar `escritor "Paper-Strewn Desk"`.
- **Fortes ficam intocados** (rancheiro/capitao/chef/vinhateiro/musico/carpinteiro + resto de magnata/arquiteto/escritor).
- Seed versionado em `docs/plans/008-*.draft.json` + reuso do `scripts/import-image-scenes.py` (atualiza por `scenario_code`). Snapshot "antes" salvo em scratchpad.

**Parte 2 — Estrutura do prompt (`src/lib/imageEngine.js`, código):**
- Trazer a cena pra frente pra o modelo pesá-la. Hoje: `photo of [descrição física ~80 palavras], [roupa], [gesto], [cena], [style]`. Novo (a afinar no plano): a cena/contexto entra logo após a abertura, antes/junto do sujeito, sem perder gesto de oferta nem sujeito real.
- Atualizar `src/lib/__tests__/imageEngine.test.js` (242) para a nova ordem, **preservando as asserções de comportamento** (todas as partes presentes; overlay ES no `quote`; filtro de `OVERLAY_SUPPRESSORS`; caption). Mudança mínima e reversível.

## Não-objetivos

- **Personas** (idade/aparência/handle) — intocadas.
- **Fluxo de vídeo** (`promptEngine.js` e cia.) — `imageEngine.js` é isolado; nada de vídeo muda.
- **Arquétipos fortes** — não reescrever o que já lê bem.
- **Roupas/gestos/specs** — fora de escopo (roupas já foram segmentadas por arquétipo antes).

## Validação & deploy

- `npm run build` verde + `node src/lib/__tests__/imageEngine.test.js` (242, atualizados) + revisão de diff.
- ⚠️ **Não há render de imagem neste ambiente.** A validação **visual** final (gerar 2–3 no staging e olhar) é do Alex — está explicitamente diferida, não é um check que eu consiga fechar aqui.
- **Deploy dos dados:** script de import em **staging** → Alex valida visual → **prod** (gate do Alex; write no PB on-host).
- **Deploy do código:** fluxo normal (push→staging auto; prod via API), gate do Alex.

## Critérios de sucesso

1. `medico` e `bombeiro` com ≥10/14 cenas que leem a profissão, mantendo tom warm.
2. Cenas artsy (gallery/sketches/paper-desk) não renderizam mais como "pintando/desenhando" (homem posando pra câmera).
3. Prompt com a cena em posição de maior peso; 242 testes verdes na nova ordem.
4. Motor de vídeo e personas provadamente intocados (não aparecem no diff).
