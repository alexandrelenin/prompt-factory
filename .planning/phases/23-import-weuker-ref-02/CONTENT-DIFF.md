# Content Diff: Weuker vs PB Prod (Phase 23 — REF-02)

**Data de reconfirmação dos artefatos:** 2026-06-12
**Método de diff:** comparação de `server.js` + inventário `u-admin.json` via python3 — NÃO git (weuker/main congelado em 75c54e7, 2026-05-23, pré-baseline)
**Baseline:** quick 260610-jg5 (importou 913 speeches / 121 scenarios / 20 outfits / 3 technical_specs)
**PB Prod:** https://pb.institutosintonia.com.br

## Artefatos Reconfirmados

| Artefato | Path servidor Weuker | mtime servidor | mtime cópia local | Status |
|----------|----------------------|---------------|-------------------|--------|
| `server.js` | `.../prompt-factory-api/server.js` | 2026-06-09 | 2026-06-12 (ok) | USADO — sem redownload necessário |
| `u-admin.json` | `.../prompt-factory-api/data/userdata/u-admin.json` | 2026-06-11 | 2026-06-12 (re-copiado) | RECOPIADO (havia sido removido na sessão de pesquisa) |

## Grep de Keywords de Feature (diff de lógica)

| Keyword | Alex (`api/server.js`) | Weuker (`server.js`) | Conclusão |
|---------|------------------------|----------------------|-----------|
| `pegaMode` | 4 | 5 | JÁ IMPORTADO (quick 260610-jg5) |
| `commentFocus` | 0 | 5 | CANDIDATO — Alex não tem |
| `MODO FOCO` | 0 | 1 | Bloco do commentFocus |
| `PATRONES` | 0 | 1 | CANDIDATO — Alex não tem |
| `classifyCompetitorBatch` | 0 | 2 | CANDIDATO — Alex não tem endpoint |
| `import-competitor` | 0 | 1 | Endpoint relacionado ao classify |
| `cta_type` | 5 | 0 | Alex está À FRENTE — preservar |
| `CANONICAL_EMOTIONS` | 4 | 0 | Alex está À FRENTE — preservar |

---

## Seção 1: LÓGICA (diff de server.js)

### Critério de decisão para lógica
- **importar**: adicionar ao server.js do Alex como está (aditivo, sem risco)
- **adaptar**: ajustar antes de inserir (preservar cta_type, não substituir SYSTEM_PROMPT)
- **descartar**: não agrega ou conflita com a arquitetura do Alex

| Item | Decisão | Justificativa |
|------|---------|---------------|
| `pegaMode` (perguntas emocionais de opinião) | **descartar** | JÁ IMPORTADO no quick 260610-jg5 — Alex tem 4 refs no server.js. |
| `commentFocus` ("MODO FOCO EN COMENTARIOS") | **adaptar** | Técnica de gatilho de comentário de baixo esforço (enquete binária, completar frase, 1 palavra/emoji, identidade fácil). Distinta do pegaMode — foca em volume de comentários imediatos. **Aditivo ao SYSTEM_PROMPT** — nunca substituir o bloco `cta_type` (SPK-05). Padrão de inserção: opcional flag `commentFocus=false` em `generateBatch` + instrução injetada no userPrompt. ⚠ Decisão final do Alex em 23-02 (escolha de produto — comment-bait mais agressivo combina com a operação Solange?). |
| Bloco `PATRONES VIRALES COMPROBADOS` no SYSTEM_PROMPT | **adaptar** | 6 padrões de copywriting de engajamento ("Engagement Bait Oi", "pregunta directa sobre sentimientos", "vulnerabilidad + pregunta", etc.). Complementa o sistema atual — **aditivo** ao SYSTEM_PROMPT. ⚠ Nunca substituir o bloco `CALL TO ACTION EMBUTIDO (campo cta_type)` — Pitfall 3 da pesquisa. Inserir APÓS o bloco cta_type como seção independente de inspiração. ⚠ Decisão final do Alex em 23-02 (estilo mais assertivo de engagement — coerente com o nicho silver-fox/40+ da Solange?). |
| Técnica scenarios via transcrição de concorrente (`generate-scenarios`) | **adaptar** | Weuker injeta `transcriptions` de competitor_refs para que o LLM descubra ambientes/locações. Alex usa lista fixa de locações + persona context. Possível enriquecimento que tornaria os cenários mais contextualmente ricos. ⚠ Baixa prioridade — impacto qualitativo incerto para o nicho Solange (ambientes hospitalares/hotel/resort já bem cobertos). Decisão final do Alex em 23-02. |
| `classifyCompetitorBatch` + `/api/import-competitor` (auto-classificação de refs colados) | **descartar** | Alex tem o modal manual de import (quick 260530-mic) que atende o fluxo atual. O auto-classify adiciona complexidade de backend (chamada IA por ref importado) sem benefício proporcional para uma operação de volume baixo. Retomado se crescimento de competitor_refs exigir. |
| `cta_type` (pergunta_ab/opiniao_direta/experiencia/desafio) | n/a — Alex à frente | Phase 19 (SPK-05). Weuker não tem. NÃO mexer. |
| `scenario_type`, `camera_type`, `speaker/companion`, caption separada, `generateSlotPrompt` | n/a — Alex à frente | Phases 17–21. Weuker não tem. NÃO mexer. |

---

## Seção 2: CONTEÚDO (diff de u-admin.json vs baseline 260610-jg5)

### Contagens por collection

| Collection | Total Weuker (2026-06-11) | Importado em 260610-jg5 | Delta bruto | Delta Solange-compat (estimado) | Delta Weuker-niche | Delta neutral |
|------------|--------------------------|--------------------------|-------------|----------------------------------|--------------------|----------------|
| personas | 13 | (Alex tem 11 próprias — B-01) | — | — | — | — |
| scenarios | 290 | 121 | +169 brutos | ~109 | ~17 | ~43 |
| speeches | 1105 | 913 | +192 brutos | ~160 (todos são romance/vulnerabilidade/pega) | 0 (nenhum com keyword cowboy/rancho) | ~32 |
| outfits | 68 | 20 | +48 brutos | ~17 (elegant/smart casual) | ~10 (cowboy/western) | ~21 |
| technical_specs | 4 | 4 (todas importadas) | 0 | — | — | — |
| competitor_refs | 373 | — (Alex já tem 373 idênticos) | **0 novos** | — | — | — |

### Filtro de nicho aplicado
**Nicho Solange:** mulher 40+, silver-fox, romance maduro, ambientes de prestígio (hotel/resort/restaurante/praia de luxo/hospital/escritório/carro de luxo).
**Nicho Weuker (descartar):** cowboy, rancho, haras, vaquero, rodeo, tractor, farm, cattle — contexto totalmente incompatível com Solange.

### Decisões por collection

#### Personas (13)
| Decisão | Justificativa |
|---------|---------------|
| **descartar todas** | Constraint de originalidade anti-Meta (B-01 / Phase 9). Alex criou 11 personas próprias para operação Solange. Importar personas do Weuker misturaria contexto de outra operação e fere a originalidade editorial exigida pela estratégia de conteúdo. Nenhuma persona do Weuker deve entrar na base do Alex. |

#### Scenarios (+169 delta brutos)
| Sub-grupo | Volume estimado | Decisão | Justificativa |
|-----------|----------------|---------|---------------|
| Cowboy/rancho/haras/vaquero | ~17 | **descartar** | Nicho Weuker — incompatível com Solange. Warning signs verificados: scenario_name com "Rancho Fence", "Horse Stable", "Ranch Bonfire", "Cowboy Hat", etc. |
| Solange-compat (hospital/hotel/praia/restaurante/carro de luxo/sunset urbano) | ~109 | **adaptar** | Volume significativo de ambientes diretamente alinhados com o nicho: Ferrari Driveway, Beach House Deck, Private Beach Sunset, Infinity Pool Ocean, Hospital Corridor Night, Luxury Resort Lobby, etc. Dedup normalizado contra existentes antes de importar. Codificar WKS122..WKS230 (aproximado). |
| Neutral (campo aberto, lago, estrada — sem identidade de nicho forte) | ~43 | **adaptar** | Avaliar item a item em 23-02; maioria são ambientes universais (outdoor genérico) que podem servir ao silver-fox. Incluir na leva de dedup. |

**Resultado scenarios:** ~152 candidatos a importar/adaptar (Solange-compat + neutral), ~17 a descartar (cowboy/rancho). Dedup contra os 531 scenarios atuais do PB pode reduzir ainda mais.

#### Speeches (+192 delta brutos)
| Sub-grupo | Volume estimado | Decisão | Justificativa |
|-----------|----------------|---------|---------------|
| Com keyword de nicho Weuker (cowboy/rancho/etc.) | 0 | n/a | Nenhum speech foi identificado com keyword do nicho Weuker. Speeches são todas em espanhol, temática romance/vulnerabilidade/curiosidade — universalmente compatíveis com silver-fox. |
| Genéricos romance/vulnerabilidade/pergunta direta/pega | ~192 | **adaptar** | Todas as 192 são idiomaticamente neutras quanto ao nicho (zero menção cowboy/rancho). Distribuição de emotion_category alinhada com as categorias canônicas do PB. Dedup normalizado filtrará qualquer sobreposição com as 913 já importadas. Codificar WK0914..WK1105 (aproximado). **Nota:** 107 das 1105 totais têm trigger de comentário (estilo commentFocus) — reforça valor de importar o `commentFocus` no server.js. |

**Resultado speeches:** ~192 candidatos a adaptar/importar via dedup. Volume final real após dedup pode ser menor (alguns podem ter variantes já existentes).

#### Outfits (+48 delta brutos)
| Sub-grupo | Volume estimado | Decisão | Justificativa |
|-----------|----------------|---------|---------------|
| Cowboy/western (leather jacket, pearl snap, flannel plaid, brown leather vest, denim cowboy, dark denim shirt) | ~10 | **descartar** | Estética incompatível com silver-fox de prestígio da Solange. Warning signs: "vintage cowboy", "rugged cowboy", "pearl snap buttons", "brown leather vest". |
| Elegant/smart casual (blazer, cashmere, linen, oxford, polo) | ~17 | **adaptar** | Diretamente compatíveis: navy blazer, charcoal cashmere, linen blazer, oxford — estética silver-fox de prestígio. Dedup contra os 193 outfits atuais. Codificar WKO021..WKO037 (aproximado). |
| Neutral (henley, fitted t-shirt, sweater, athleisure) | ~21 | **adaptar** | Avaliar item a item; a maioria serve a silver-fox genérico. Incluir no dedup. |

**Resultado outfits:** ~38 candidatos a adaptar/importar, ~10 a descartar.

---

## Seção 3: COMPETITOR_REFS (dedup)

| Coleção | Weuker (2026-06-11) | Alex já tem | Novos | Decisão |
|---------|---------------------|-------------|-------|---------|
| competitor_refs | 373 | 373 | **0** | **descartar** (zero novos) |

**Justificativa:** Os 373 refs do Weuker são **100% idênticos** aos 373 que o Alex já tem — mesma fonte única ("Corazones que Conectan"), mesmas datas de import (2026-05-24: 327 refs, 2026-05-25: 46 refs). Dedup confirmado por fonte + datas (D-03). Não há nenhum ref novo a importar. O pipeline de dedup por `text_hash` (quick 260530-mic) confirmaria isso byte-a-byte se necessário.

---

## Resumo de Decisões

### Lógica (server.js)

| Item | Decisão |
|------|---------|
| pegaMode | descartar (já importado) |
| commentFocus | **adaptar** (gate Alex em 23-02) |
| PATRONES VIRALES COMPROBADOS | **adaptar** (gate Alex em 23-02) |
| Técnica scenarios via transcrição | **adaptar** (gate Alex em 23-02, baixa prioridade) |
| classifyCompetitorBatch + /api/import-competitor | **descartar** |

### Conteúdo (u-admin.json)

| Collection | descartar | adaptar/importar |
|------------|-----------|-----------------|
| personas | 13 | 0 |
| scenarios | ~17 | ~152 |
| speeches | 0 | ~192 |
| outfits | ~10 | ~38 |
| technical_specs | 0 | 0 (já importados) |
| competitor_refs | 373 | 0 |

**Total decisões:** 5 itens de lógica (3 adaptar/gate, 2 descartar) + ~382 itens de conteúdo a descartar + ~382 a adaptar/importar (pré-dedup).

---

## Fluxo de Dedup para Import

**Método (idêntico ao quick 260610-jg5):** correspondência exata normalizada.

```
1. unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode()
2. re.sub(r'\s+', ' ', result).strip().lower()
```

Campo por collection:
- `speeches`: `speech_text`
- `scenarios`: `scenario_description`
- `outfits`: `outfit_description`

Importar apenas itens cujo texto normalizado NÃO existe no PB atual.

**Mapeamento emotion_category** (Weuker → PB canônico): igual ao quick 260610-jg5 — 33 variantes → 7 canônicas. Ver `.planning/quick/260610-jg5.../CONTENT-DIFF.md` §"Mapeamento de emotion_category".

---

## Gate de Aprovação (D-05)

Este documento é o entregável da Plan 23-01. Nenhum deploy foi feito nesta plan.

**Próximo passo (23-02):** Alex aprova item a item as decisões marcadas com "gate Alex" acima, depois Claude executa o deploy via script python3 + PB admin.

**Prioridades sugeridas para aprovação:**
1. **Speeches (+192):** risco mínimo, zero nicho Weuker, volume relevante, dedup protege contra duplicatas.
2. **Scenarios Solange-compat + neutral (~152):** ambientes úteis, apenas ~17 descartados por nicho.
3. **Outfits elegant + neutral (~38):** visual silver-fox direto.
4. **commentFocus + PATRONES VIRALES:** decisão de produto — comment-bait combina com a operação Solange?
5. **Técnica scenarios via transcrição:** baixa prioridade, efeito qualitativo incerto.

---

*Gerado em 2026-06-12 | Artefatos: server.js (2026-06-09) + u-admin.json (2026-06-11) | Nenhum dado do Weuker commitado neste repositório*

---

## VEREDITO DO ALEX (gate D-05 — 23-02, 2026-06-12)

**Resultado do gate: NADA APROVADO. Toda a importação foi REJEITADA.**

| Item | Decisão proposta (23-01) | **Veredito Alex (23-02)** |
|------|--------------------------|---------------------------|
| Personas (13) | descartar | **Rejeitado** (não importar — B-01/originalidade) |
| Scenarios (~152 Solange-compat + neutral) | adaptar | **Rejeitado** (não importar) |
| Speeches (~192) | adaptar | **Rejeitado** (não importar) |
| Outfits (~38) | adaptar | **Rejeitado** (não importar) |
| competitor_refs | 0 novos | n/a (nada a fazer) |
| Lógica `commentFocus` | adaptar (gate) | **Rejeitado** — não anexar ao server.js |
| Lógica `PATRONES VIRALES` | adaptar (gate) | **Rejeitado** — não anexar ao server.js |
| Lógica scenarios via transcrição | adaptar (baixa pri) | **Rejeitado** |
| `classifyCompetitorBatch`/import-competitor | descartar | **Rejeitado** (confirmado) |

**Deploy realizado:** NENHUM. Zero POST ao PB de prod, zero edição em `api/server.js`. O `cta_type`/SYSTEM_PROMPT do Alex permanece intocado.

**Conclusão REF-02:** o diff foi documentado e avaliado (Success Criteria 1 e 2 da Phase 23). Alex optou por não importar nada do Weuker nesta rodada — alinhado com "controle antes de velocidade" (D-05) e a constraint "operação Alex apenas". Artefatos copiados do Weuker (`/tmp/weuker-23/` — server.js + u-admin.json) removidos do disco.
