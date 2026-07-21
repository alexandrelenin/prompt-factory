# 004 — Limpeza do catálogo · rascunho para revisão

_Criado: 2026-07-20. Handoff auto-contido — dá pra limpar o contexto e retomar só com este arquivo + a memória `prompt-catalog-variety-gaps`. Segue o espírito do `003-black-tie-outfits.md`._

> ✅ **APLICADO EM PROD 2026-07-20/21.** Gap A: nada a fazer (75 inativos). Gap B: 5 rancheiro ganharam `dress_code`, 20 outfits mortos → `inactive`. Gap C (escolha do Alex = C2 curado): os 126 cenários estrandados ganharam `archetype` — **0 ativos sem archetype** (era 126); pool de cena por archetype subiu de 33 → 39–60 (magnata +82%). Aviação: 20 premium/pilotagem → magnata, resto (lifestyle) distribuído entre todos. 151 PATCHes via `scripts/backfill-catalog.py` (contabo/container direto). Mapa: `004-scene-archetype-map.json`. Impacto na SAÍDA aparece nos próximos lotes gerados.
>
> _(Contexto original abaixo — a investigação achou que 2 dos 3 gaps eram quase não-issues; o único substantivo era o Gap C, tratado como boost de variedade opt-in.)_

## Por que isso existe

O Alex quis fechar os gaps de catálogo da revisão de 17/07 (75 cenários sem `scenario_type`, 28 outfits sem `dress_code`, 252 cenários nunca usados) **antes de começar feature nova**. Investiguei os três em prod (read-only, 2026-07-20). Resultado abaixo.

## Estado atual (verificado em prod, 2026-07-20)

- scenarios: **564 total / 489 active**. outfits: **210 total**. generated_prompts: **2106**. Cenários distintos já usados: **335**.
- Código relevante (`src/lib/promptEngine.js`):
  - Pool de cenário (L430-432): `matchScenarios = por archetype+active`; `fallback = sem archetype+active`; `pool = match.length>0 ? match : fallback`. **É "OU": o pool genérico (sem archetype) só entra quando o archetype NÃO tem nenhum específico.**
  - Pool de fala (L448): `[...matchSpeeches, ...fallbackSpeeches]` — **é UNIÃO.** ← cenário e fala são **inconsistentes**; essa é a causa do Gap C.
  - `pickCompatibleTechSpec('')` → `'standard'` (L332): cenário sem `scenario_type` renderiza como solo/standard.

---

## Gap A — 75 cenários sem `scenario_type` → **NÃO-ISSUE (dropar)**

**Verificado:** os **75 são TODOS inativos** (`active=0`). Códigos tipo `POO03/MAN17/JET02/GOL08` — cenários velhos desativados na triagem.

- `matchScenarios` filtra `status==='active'` → cenário inativo **nunca é selecionado**. `scenario_type` vazio neles **não afeta nada** na geração.
- `scripts/retag-scenarios.mjs` só processa `status="active"` (L102-103) → **não toca esses 75** de qualquer jeito. Re-rodar o retag é no-op aqui.

**Veredito:** não fazer nada. Backfill de `scenario_type` em cenário inativo é puro cosmético, impacto zero. *(Se um dia reativar algum, aí sim classificar — mas não é o caso agora.)*

---

## Gap B — 28 outfits sem `dress_code` → **pequeno (5 importam)**

**Verificado:** 25 active + 3 inactive. Dos 25 ativos: **5 `rancheiro`** (`RAN-O17/O19/O20`, `WKO...`) + **20 sem archetype** (`WKO*`).

- Os **20 sem archetype = peso morto**: `poolOutfits = matchOutfits.length>0 ? matchOutfits : fallbackOutfits` (L460-462). Como todo archetype tem outfits específicos, os genéricos **nunca são sorteados** — com ou sem `dress_code`.
- Os **5 rancheiro** são selecionáveis. Sem `dress_code`, `filterByFormality` pula a restrição (D-16-08 graceful) → podem cair em **qualquer slot, inclusive 20h** (onde deviam ser só formal/black-tie). É a única incoerência real do Gap B.

**Proposta (ajuste à vontade):**
1. **Classificar `dress_code` dos 5 rancheiro** (ler descrição → casual/smart-casual/formal). Barato: read + 5 PATCHes. Reaproveita a lógica de `deploy/pocketbase/catalog-generation/classify-dress-code.js`.
2. **Os 20 genéricos:** deprecar (`status=inactive`) por serem peso morto, **ou** só ignorar. Não vale backfillar `dress_code` de quem nunca é sorteado.

**Veredito:** vale fazer o item 1 (5 outfits, coerência do slot 20h). Item 2 é higiene opcional.

---

## Gap C — 252 (agora 229) nunca usados → **o único item de verdade, e é OPORTUNIDADE, não bug**

**Verificado — decomposição dos 229 nunca-usados:**

| Bucket | Qtd | O que é | Ação |
|---|---|---|---|
| **Inativos** | 75 | desativados, nunca-usado é esperado | deixar |
| **Ativos COM archetype** | ~28 | 0–10 por archetype (bombeiro 10 pq só tem 45 prompts gerados; resto 0–4) | **deixar** — cauda longa saudável, sai com o tempo |
| **Ativos SEM archetype** | **126** | **`WKS*` (121) + `P01*` (5)** — biblioteca genérica boa e on-brand (Lounge Fireplace, Hotel Terrace Dinner, Rooftop Helipad, Cockpit Flight…). `scenario_type` já setado (solo 91 / vehicle 21 / movement 13). | **decisão do Alex ↓** |

**A causa dos 126 estarem parados:** o pool de cenário é "OU" (L432) — genérico só entra quando o archetype não tem específico. Como todo archetype tem 33 específicos, os 126 genéricos **nunca são alcançados**. (A fala não tem esse problema porque usa UNIÃO, L448.)

**Isso não é um bug quebrando nada** — é conteúdo bom parado. A pergunta é se vale **desestrandar** (ganho de variedade) ou **deixar/deprecar**.

**Opções (ajuste à vontade):**

- **C1 — União no pool de cenário (alinhar com fala).** Trocar L432 pra `[...matchScenarios, ...fallbackScenarios]`. Mudança de engine minúscula, mas ⚠️ **desestranda os 126 de uma vez → cada archetype vira 33 específicos + 126 genéricos (~79% genérico)**. Isso **dilui muito a identidade do archetype** (a cena de vinha do vinhateiro vira minoria). **NÃO recomendo cru** — dilui demais.
- **C2 — Atribuir archetype aos 126 por fit (recomendado se quer o boost).** Classificar cada WKS pro archetype que mais combina (helipad/jet/cockpit → magnata/capitao; gym/boxing → qualquer; lounge/hotel/rooftop → magnata/musico/medico…) e backfillar `archetype`. Controlado (cada archetype ganha um top-up curado, ~11 cada), sem diluição cega. Custo: uma passada de classificação (padrão do `retag-scenarios`) + backfill. **~4x a variedade de cena** por archetype.
- **C3 — Deprecar os 126** (`status=inactive`). Limpo, mas joga fora conteúdo bom.
- **C4 — Deixar como está.** Inócuo (não atrapalham nada). Zero custo.

**Veredito honesto:** os 126 **não estão prejudicando nada** — é variedade adormecida. Se o objetivo é "limpar", **C4 (deixar)** já resolve — não há sujeira funcional. Se o objetivo é **mais variedade de cena**, **C2 (atribuir archetype)** é o caminho certo, controlado. **C1 dilui demais; evitar.**

---

## ⚠️ Dependências / riscos

- **Tudo que escreve em prod precisa da aprovação do Alex** (mesma regra dos 002/003).
- **C1 (união)** muda a distribuição de cena de TODA a geração — testar num lote antes de considerar definitivo. **C2** é aditivo e mais seguro (só preenche `archetype` de quem estava parado).
- **Ferramental:** os scripts `.mjs` de backfill (`retag-scenarios.mjs`, `classify-dress-code.js`) assumem **node + creds superuser + URL morto** (`pb.institutosintonia.com.br`). Prod hoje é python-no-contabo + container direto (`http://10.0.1.8:8080`) + creds reviewer. Qualquer backfill vai precisar de um script python no padrão do `scripts/import-scenarios.py` / `import-outfits.py` (ou adaptar os `.mjs`). Nenhum backfill roda "como está".

## Resultado (aplicado 2026-07-20/21)

1. ✅ **Gap A:** nada a fazer (75 sem `scenario_type` = todos inativos, impacto zero).
2. ✅ **Gap B:** 5 rancheiro classificados (`RAN-O16/O17/O19`→smart-casual, `RAN-O18/O20`→casual; nenhum formal → param de cair no 20h); 20 outfits `WKO*` mortos → `inactive`.
3. ✅ **Gap C = C2 curado** (escolha do Alex): 126 cenários ganharam `archetype`. Fits limpos na casa natural (hospital→medico, mar→capitao, rancho→rancheiro, academia→bombeiro); 20 cenas de aviação premium/pilotagem → magnata; aviação-lifestyle + lounge distribuídos entre TODOS (ideia do Alex: qualquer silver-fox pode ter cena aspiracional de avião). **0 cenários ativos sem archetype** (era 126); pool por archetype 33 → 39-60. Ressalva do "~4x": ganho real +18% a +82% (base era 33, não ~8).
4. ⬜ **Verificar na saída:** gerar um lote e conferir se a variedade de cena por archetype sobe (esp. cenas de aviação/lifestyle aparecendo). O supply cresceu; a saída melhora nos próximos lotes.

## Artefatos
- `docs/plans/004-scene-archetype-map.json` — mapa código→archetype (fonte de verdade do Gap C, auditável).
- `docs/plans/004-backfill-ops.json` — as 151 operações aplicadas (5 dress_code + 20 deprecate + 126 archetype).
- `scripts/backfill-catalog.py` — aplicador genérico de PATCHes (reusável pra próximos backfills).

## Como consultar a prod (read-only)

Mesmo padrão dos 002/003: `ssh contabo` → `python3` lê o env do container Express (`docker ps | grep marv90lu59ix8894wbjzqaqe`) pra `PB_REVIEWER_EMAIL`/`PB_REVIEWER_PASSWORD` → bate **direto no container** `http://10.0.1.8:8080` (evita Cloudflare 1010; sem node no contabo → python). `scripts/measure-variety.py` já dá o agregado supply vs saída.
