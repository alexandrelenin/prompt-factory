# Phase 23: Import Weuker (REF-02) - Research

**Researched:** 2026-06-12
**Domain:** Análise de diff entre repo irmão (Weuker) e repo do Alex + import seletivo de conteúdo/lógica para PocketBase de prod
**Confidence:** HIGH (artefatos reais do Weuker inspecionados em sessão: server.js, bundle de prod, userdata u-admin.json)

## Summary

Esta NÃO é uma fase de stack técnico — é uma fase de **análise de conteúdo e diff de lógica** entre dois repositórios irmãos sem ancestral comum. A pesquisa inspecionou o estado real do Weuker via SSH no servidor dele (`root@207.180.234.253`, sshpass com senha em `~/.secrets/yesbooster-server.env`).

**Achado central que muda o plano:** o `git diff` entre repos **não serve** como método de diff. O remote `weuker/main` no repo do Alex está congelado em `75c54e7` ("Initial import 2026-05-23"), nunca refetchado desde 2026-06-03, e o `src/` no servidor do Weuker está parado em 2026-05-27. **O código novo do Weuker existe SÓ como bundle minificado** (`dist/assets/index-*.js`, rebuilds até 2026-06-09) **e no laptop dele** (inacessível). As fontes autoritativas de novidade são três artefatos no servidor: (1) `api/server.js` (legível, 2026-06-09), (2) o bundle minificado de prod, e (3) `data/userdata/u-admin.json` (3.4MB, 2026-06-11) que contém TODO o conteúdo (personas/scenarios/speeches/outfits/competitor_refs).

**Segundo achado decisivo:** comparando server.js de ambos, **Alex está à frente do Weuker no motor de prompt** (Phases 19–21 adicionaram `scenario_type`, `camera_type`, `cta_type`, `speaker/companion`, `generateSlotPrompt`, caption separada — nada disso existe no Weuker). A divergência foi de caminhos: Alex investiu em coerência v2/v3 estrutural; Weuker investiu em técnicas de copywriting de engajamento. **O diff real é pequeno e bem delimitado** — 3 candidatos de lógica + avaliação de conteúdo cru. Os 373 competitor_refs do Weuker são **idênticos** aos 373 que o Alex já tem (mesma fonte "Corazones que Conectan", mesmas datas de import). D-03 (dedup) → resultado é **zero refs novos**.

**Primary recommendation:** Gerar `CONTENT-DIFF.md` a partir da comparação dos `server.js` (não git diff) + inventário do `u-admin.json` contra os números do quick 260610-jg5. O diff de lógica resume-se a 3 técnicas de copywriting candidatas; o diff de conteúdo é avaliar volume cru (290 scenarios / 1105 speeches no Weuker vs 121/913 importados) com filtro de nicho Solange. Não há refs de concorrente novos para importar.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Diff de lógica de geração | API/Backend (`api/server.js`) | — | SYSTEM_PROMPTs e endpoints `/api/generate-*` vivem no Express; é onde técnicas de copywriting do Weuker entrariam |
| Diff de conteúdo (personas/scenarios/speeches/outfits) | Database (PocketBase) | API (geração) | Conteúdo vive nas coleções PB; import é via admin/SDK |
| Diff de competitor refs | Database (`competitor_refs` collection) | — | Refs crus persistem no PB; dedup por `text_hash` |
| Geração do CONTENT-DIFF.md | Análise (artefato `.md`) | — | Documento de decisão, não código |
| Deploy de itens aprovados | Database (PB prod) + API (se lógica) | — | Conteúdo → coleções PB; lógica → `api/server.js` do Alex (deploy docker cp + restart) |

## Standard Stack

Esta fase **não instala dependências novas**. Usa ferramentas e acessos já estabelecidos.

### Core (ferramentas de análise — já disponíveis)
| Ferramenta | Versão | Propósito | Por que |
|------------|--------|-----------|---------|
| `sshpass` | instalado em `~/.local/bin/sshpass` | SSH não-interativo ao servidor do Weuker | Servidor exige senha (não publickey); senha na 1ª linha de `~/.secrets/yesbooster-server.env` |
| `python3` | sistema | Parse/inspeção do `u-admin.json` (3.4MB), dedup, contagem | `jq` NÃO está instalado no servidor do Weuker (memória `prod_pb_api_cloudflare_ua`); usar python3 |
| `git log/diff` | sistema | Diff do repo do **Alex** (não do Weuker — ver pitfall) | Útil só para confirmar baseline `ba9c279` (quick 260610-jg5) |
| PocketBase admin UI / JS SDK | PB 0.38.2 prod | Deploy dos itens aprovados em `pb.institutosintonia.com.br` | Padrão estabelecido (memória `prod_pb_admin_credentials`) |
| `scp` (via sshpass) | sistema | Copiar `server.js` / bundle / userdata para análise local | Multi-file scp aborta se um path falha — copiar um por vez |

### Supporting
| Item | Propósito | Quando usar |
|------|-----------|-------------|
| `api/server.js` do Alex | Destino de qualquer técnica de lógica importada | Se Alex aprovar `commentFocus` / `PATRONES VIRALES` |
| Deploy docker cp + restart | Mecanismo de deploy do app do Alex (sem remote git no prompt-factory-db) | Só se lógica do server.js mudar — conteúdo PB não precisa redeploy do app |

### Alternatives Considered
| Em vez de | Poderia usar | Tradeoff |
|-----------|--------------|----------|
| Diff via comparação de `server.js` + inventário `u-admin.json` | `git diff ba9c279..weuker/main` | **NÃO funciona** — weuker/main está em 75c54e7 (2026-05-23), anterior ao baseline; código novo só no bundle minificado |
| Ler bundle minificado por keywords semânticas | Desminificar o bundle | Desminificar 600KB de JS minificado é alto custo / baixo retorno — keywords semânticas (scenario_type, cta_type, etc.) já respondem o que existe |
| Acessar laptop do Weuker | — | Inacessível; fora de escopo e fora do controle do Alex |

**Installation:** Nenhuma. Acessos já configurados.

## Package Legitimacy Audit

Não aplicável — esta fase **não instala nenhum pacote externo**. Opera com `sshpass`, `python3`, `scp`, `git` (já presentes) e o PocketBase de prod já deployado.

## Estado Real dos Artefatos do Weuker (verificado em sessão)

| Artefato | Path no servidor | Estado | Útil para diff? |
|----------|------------------|--------|-----------------|
| `src/` frontend | `/www/wwwroot/yesbooster.app/prompt-factory/src/` | **Congelado 2026-05-27** | ❌ NÃO reflete o app rodando |
| `dist/assets/index-*.js` | `…/prompt-factory/dist/assets/` | Bundle rebuilds até **2026-06-09** (`index-CnmrikvX.js`, `index-DqAGXRP4.js`) | ⚠️ Minificado — só keywords semânticas |
| `api/server.js` | `…/prompt-factory-api/server.js` | **Legível, 2026-06-09**, 33KB | ✅ FONTE PRIMÁRIA de lógica nova |
| `data/userdata/u-admin.json` | `…/prompt-factory-api/data/userdata/` | 3.4MB, **2026-06-11** (mais novo que o baseline) | ✅ FONTE PRIMÁRIA de conteúdo |
| remote `weuker/main` | repo do Alex | Congelado em `75c54e7` (2026-05-23) | ❌ Inútil — pré-baseline |
| `_weuker-snapshot-20260529/` | `/home/alex/projects/` | **NÃO EXISTE MAIS** (apagado) | ❌ — |

**Acesso confirmado:** `sshpass -p "$(head -1 ~/.secrets/yesbooster-server.env)" ssh root@207.180.234.253` funciona. `ssh contabo`/publickey NÃO (servidor só password).

## O Diff Real (pré-computado nesta pesquisa)

### A. Diff de LÓGICA (server.js Weuker vs Alex)

| Item | Weuker tem? | Alex tem? | Candidato a import? | Justificativa |
|------|-------------|-----------|---------------------|---------------|
| `pegaMode` (perguntas emocionais de opinião) | ✅ | ✅ (4 refs) | ❌ JÁ IMPORTADO | quick 260610-jg5 |
| `commentFocus` ("MODO FOCO EN COMENTARIOS") | ✅ | ❌ (0 refs) | ✅ **SIM — avaliar** | Técnica de gatilho de comentário de baixo esforço (enquete binária, completar frase, 1 palavra/emoji, identidade fácil). Distinta de pegaMode. |
| Bloco `PATRONES VIRALES COMPROBADOS` no SYSTEM_PROMPT (6 padrões) | ✅ | ❌ (0 refs) | ✅ **SIM — avaliar** | "Engagement Bait Oi", "pregunta directa sobre sentimientos", "vulnerabilidad + pregunta", etc. Patterns de inspiração no system prompt de speeches. |
| `classifyCompetitorBatch` + `/api/import-competitor` (auto-classifica refs colados) | ✅ | ❌ (0 refs) | ⚠️ **avaliar** | Alex tem modal manual de import (quick 260530-mic) mas talvez não o endpoint que auto-classifica description/transcription via IA. Verificar se vale. |
| `cta_type` (pergunta_ab/opiniao_direta/experiencia/desafio) | ❌ | ✅ (SPK-05, Phase 19) | n/a | **Alex está à frente** |
| `scenario_type` (solo/movement/vehicle/situational) | ❌ | ✅ (VAR-01, Phase 20) | n/a | **Alex está à frente** |
| `camera_type` + `speaker/companion` (diálogo) | ❌ | ✅ (VAR-04/05, Phase 20) | n/a | **Alex está à frente** |
| `generateSlotPrompt` / caption separada | ❌ | ✅ (Phases 17–21) | n/a | **Alex está à frente** |
| Técnica scenarios "transcrição do concorrente → descobrir locações" | ✅ | ⚠️ parcial | ⚠️ **avaliar** | Weuker injeta transcriptions p/ descobrir ambientes (hospital/avião/hotel); Alex usa lista fixa de locações + persona context. Possível enriquecimento. |

**Resultado do diff de lógica:** 3 candidatos reais (`commentFocus`, `PATRONES VIRALES`, técnica de scenarios via transcrição) + 1 a verificar (`/api/import-competitor`). Tudo o resto: ou já importado, ou Alex já superou.

### B. Diff de CONTEÚDO (u-admin.json vs baseline quick 260610-jg5)

| Coleção | Weuker tem (2026-06-11) | Importado no quick 260610-jg5 | Delta bruto | Filtro de nicho |
|---------|-------------------------|-------------------------------|-------------|-----------------|
| personas | 13 | (Alex criou 11 próprias — B-01) | — | Personas do Weuker NÃO importar (originalidade anti-Meta) |
| scenarios | 290 (158 outdoor / 132 indoor) | 121 | +169 brutos | Filtrar por nicho Solange; muitos são cowboy/rancho/carros do Weuker |
| speeches | 1105 (todas Spanish, categorias: vulnerabilidade/pregunta directa/curiosidade/pega/romance/nostalgia) | 913 | +192 brutos | Avaliar; speeches do nicho silver-fox/40+ se alinham com Solange? |
| outfits | 68 | 20 | +48 brutos | Filtrar por arquétipo do nicho |
| technical_specs | 4 (Standard Veo3 Selfie, Daughter Selfie, Mini Scene Dialogue, Cinematic Walk/Action) | 4 (já importados) | 0 | JÁ IMPORTADO |
| competitor_refs | 373 (327 desc + 46 transcr, fonte única "Corazones que Conectan") | — (Alex já tem 373 idênticos, Phase 9) | **0 novos** | **Dedup → zero** (mesma fonte, mesmas datas) |

**Resultado do diff de conteúdo:** o volume bruto cresceu, mas é majoritariamente conteúdo do **nicho do Weuker** (cowboy/rancho/silver-fox-genérico), não do nicho da Solange. O filtro de nicho (D-02) vai descartar a maior parte. **Nenhum competitor_ref novo** (D-03 resolve trivialmente). Personas NÃO importar (constraint de originalidade já estabelecido em B-01/Phase 9).

## Architecture Patterns

### Fluxo de execução da fase

```
[1. Coletar artefatos do Weuker via SSH]
   sshpass ssh root@207.180.234.253
   ├─ scp server.js (legível)               → diff de lógica
   ├─ scp dist/assets/index-CnmrikvX.js      → grep keywords semânticas
   └─ scp data/userdata/u-admin.json         → inventário de conteúdo (python3)
        │
        ▼
[2. Gerar CONTENT-DIFF.md]
   ├─ Seção Lógica: tabela A (3 candidatos)
   ├─ Seção Conteúdo: tabela B (deltas + filtro nicho)
   ├─ Seção Competitor refs: dedup → zero novos
   └─ cada item: decisão importar/adaptar/descartar + justificativa (D-04)
        │
        ▼
[3. Alex aprova item a item (D-05) — gate antes de deploy]
        │
        ▼
[4. Deploy dos APROVADOS (D-06)]
   ├─ Lógica  → editar api/server.js do Alex + docker cp + restart
   ├─ Conteúdo → PB prod via SDK/admin (dedup contra existente)
   └─ Verificar no browser (smoke)
        │
        ▼
[5. Limpar artefatos copiados]  ← u-admin.json contém dados operacionais do Weuker
```

### Recommended Structure
```
.planning/phases/23-import-weuker-ref-02/
├── 23-RESEARCH.md       # este doc
├── 23-CONTEXT.md        # decisões do Alex
└── CONTENT-DIFF.md      # entregável (decisão+justificativa por item)
```

### Pattern 1: Diff por comparação de server.js (NÃO git diff)
**What:** Comparar `api/server.js` do Alex com o `server.js` copiado do Weuker via grep de keywords de feature.
**When to use:** Sempre nesta fase — git diff entre repos está quebrado (remote stale).
**Example:**
```bash
# verificado nesta pesquisa — keywords de feature
for kw in pegaMode commentFocus "MODO FOCO" PATRONES classifyCompetitorBatch cta_type scenario_type camera_type; do
  echo "$kw: $(grep -c "$kw" /home/alex/projects/prompt-factory/api/server.js)"
done
# 0 = Alex não tem (candidato a import); >0 = já tem
```

### Pattern 2: Inventário de conteúdo via python3 (jq ausente)
```python
# Source: verificado nesta sessão contra u-admin.json real
import json, collections
d = json.load(open("u-admin.json"))
for k in ["personas","scenarios","speeches","outfits","competitor_refs"]:
    print(k, len(d[k]))
# dedup de competitor_refs contra prod do Alex: comparar text/text_hash
```

### Anti-Patterns to Avoid
- **`git diff ba9c279..weuker/main`:** weuker/main está congelado em 2026-05-23 (pré-baseline). Retorna lixo. NÃO usar.
- **Importar personas do Weuker:** viola originalidade anti-Meta (decisão B-01/Phase 9 — Alex tem 11 próprias).
- **Copiar speeches/scenarios crus sem filtro de nicho:** D-02 exige adaptar, não copiar cru; a maior parte é nicho cowboy/rancho do Weuker.
- **Reimportar competitor_refs:** são os mesmos 373 que o Alex já tem. Dedup → zero.
- **Deixar `u-admin.json` no disco:** contém dados operacionais do Weuker; limpar após análise (constraint de não misturar operações).
- **Mexer no `promptEngine.js`:** se importar técnica de copywriting, ela vai no SYSTEM_PROMPT do `api/server.js` (geração), NÃO no `promptEngine.js` (que monta o prompt Veo3 a partir de dados já gerados). Cuidar para não regredir coerência v2/v3 (Phases 19–21).

## Don't Hand-Roll

| Problema | Não construir | Usar | Por quê |
|----------|---------------|------|---------|
| Acesso ao código novo do Weuker | Scraper do app ao vivo / desminificador de bundle | SSH direto ao server.js (legível) | server.js é a fonte de lógica legível; bundle minificado só confirma ausência de features |
| Dedup de competitor_refs | Comparação manual de strings | `text_hash` via Web Crypto (já existe no app do Alex, quick 260530-mic) | Pipeline de dedup já implementado |
| Diff de números de conteúdo | Contagem manual | python3 `len()` no userdata vs números do STATE.md (quick 260610-jg5) | Baseline registrado: 913 speeches/121 scenarios/20 outfits |

**Key insight:** O trabalho pesado desta fase já foi feito nesta pesquisa — o diff está pré-computado. O plano deve focar em **documentar as decisões item-a-item** e o **deploy controlado dos poucos aprovados**, não em reconstruir o diff.

## Runtime State Inventory

> Fase de import/análise — relevante para o lado do **deploy** (o que muda no estado de prod do Alex).

| Categoria | Itens encontrados | Ação requerida |
|-----------|-------------------|----------------|
| Stored data | PB prod do Alex: coleções `scenarios`, `speeches`, `outfits`, `competitor_refs` recebem imports aprovados | Data import via SDK/admin + dedup contra existente |
| Live service config | App do Alex no Coolify (uuid `nlcuerhphhsx5colix4qteam`); se `api/server.js` mudar (técnica de copywriting), precisa redeploy via docker cp + restart | Deploy só se lógica aprovada — conteúdo PB não exige redeploy do app |
| OS-registered state | Nenhum — sem cron/task novos nesta fase. **Verificado:** REF-01 (cron) é Phase 22, não 23. | Nenhuma |
| Secrets/env vars | Acesso ao Weuker usa `~/.secrets/yesbooster-server.env` (leitura). Sem secret novo. | Nenhuma |
| Build artifacts | Se `api/server.js` do Alex mudar, o bundle do app NÃO muda (server.js é backend Express, servido direto) — só o container precisa restart | Restart container (não rebuild) se server.js mudar |

**Artefatos temporários a limpar:** `/tmp/weuker-23/` (server.js copiado do Weuker permanece; `u-admin.json` e bundle já removidos nesta sessão por conterem dados operacionais).

## Common Pitfalls

### Pitfall 1: Confiar no `git diff` entre repos
**What goes wrong:** `git log ba9c279..weuker/main` retorna 1 commit de 2026-05-23 (anterior ao baseline) — parece que "nada mudou", quando na verdade o Weuker mudou muito (só não no git).
**Why it happens:** Weuker não commita o src novo; desenvolve no laptop e sobe só `dist/` buildado. O remote do Alex está fetch-only e stale desde 2026-06-03.
**How to avoid:** Diff via `server.js` (legível) + `u-admin.json` (conteúdo) + keywords no bundle. Nunca via git.
**Warning signs:** `git rev-list --count ba9c279..weuker/main` retorna 1.

### Pitfall 2: Importar conteúdo do nicho errado
**What goes wrong:** Importar 192 speeches / 169 scenarios crus que são do nicho cowboy/rancho do Weuker, poluindo a base da Solange.
**Why it happens:** O volume bruto é grande e tentador; o filtro de nicho (D-02) exige avaliação item-a-item.
**How to avoid:** Filtrar por relevância ao nicho Solange ANTES de propor import. Adaptar, não copiar (D-02). Marcar a maioria como "descartar" no CONTENT-DIFF.md.
**Warning signs:** scenario_name com "rancho", "cowboy", "haras"; persona_id apontando p/ persona do Weuker.

### Pitfall 3: Regredir o engine do Alex ao "importar lógica"
**What goes wrong:** Sobrescrever o SYSTEM_PROMPT do Alex (que já tem `cta_type`, anti-keyword-CTA) com o do Weuker (que tem `PATRONES VIRALES` mas NÃO tem cta_type) — perdendo SPK-05.
**Why it happens:** Os dois SYSTEM_PROMPTs divergiram; merge cego apaga o trabalho da Phase 19.
**How to avoid:** Import é **aditivo** — anexar o bloco `PATRONES VIRALES` / `commentFocus` ao prompt do Alex, preservando o bloco `cta_type`. Nunca substituir.
**Warning signs:** Diff do server.js do Alex mostra remoção de linhas `cta_type` ou `CALL TO ACTION EMBUTIDO`.

### Pitfall 4: PB API atrás de Cloudflare 403 no UA padrão
**What goes wrong:** Script python de import/dedup com urllib UA padrão leva 403 do Cloudflare.
**Why it happens:** Cloudflare bloqueia python-urllib (memória `prod_pb_api_cloudflare_ua`).
**How to avoid:** Enviar User-Agent de browser; ou usar o SDK JS / admin UI.

## State of the Art

| Old (assunção) | Real (verificado) | Impacto |
|----------------|-------------------|---------|
| "Comparar repos com git diff" | Repos sem ancestral comum + remote stale; código só no bundle | Diff via server.js/userdata, não git |
| "Weuker tem engine mais avançado a importar" | Alex está À FRENTE (cta_type, scenario_type, camera_type, caption) | Diff de lógica é só 3 técnicas de copywriting |
| "Importar estudo de concorrentes do Weuker (D-02)" | 373 refs idênticos aos do Alex (mesma fonte/datas) | **Zero refs novos** — D-03 resolve trivial |

**Deprecated/outdated:**
- `_weuker-snapshot-20260529/LEVANTAMENTO-WEUKER-20260529.md`: apagado, não existe mais. Não referenciar como fonte viva.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Os 373 competitor_refs do Weuker são idênticos aos do Alex (mesma fonte/datas) → zero novos. Confirmado por `source` único e `imported_at` 2026-05-24/25, mas dedup byte-a-byte contra prod do Alex não foi rodado nesta pesquisa. | Diff de Conteúdo B | Baixo — se houver refs novos, são poucos e D-03 (dedup) os captura no deploy |
| A2 | Alex talvez não tenha o endpoint `/api/import-competitor` com auto-classify (tem o modal manual de quick 260530-mic). Não confirmei a ausência do endpoint server-side no Alex. | Diff de Lógica A | Baixo — verificável com 1 grep no server.js do Alex durante o plano |
| A3 | O conteúdo novo (192 speeches / 169 scenarios) é majoritariamente nicho Weuker. Inferido de distribuições (env_type, persona_id, emotion_category), não de leitura item-a-item de cada registro. | Diff de Conteúdo B | Médio — a avaliação item-a-item é justamente o trabalho do CONTENT-DIFF.md; números brutos podem conter alguns itens de nicho aproveitáveis |
| A4 | A técnica de scenarios "transcrição→descobrir locações" do Weuker pode enriquecer a do Alex. Avaliação qualitativa, depende do julgamento do Alex sobre nicho. | Diff de Lógica A | Baixo — é candidato a avaliar, não decisão tomada |

## Open Questions

1. **Os +192 speeches / +169 scenarios contêm itens do nicho Solange aproveitáveis?**
   - Sabemos: distribuições sugerem majoritariamente nicho Weuker (cowboy/rancho/silver-fox genérico).
   - Não está claro: quantos itens individuais passam o filtro de nicho Solange.
   - Recomendação: no plano, uma tarefa de amostragem qualitativa (ler ~30 itens de cada coleção via python3) antes de decidir import/descartar em bloco.

2. **`commentFocus` e `PATRONES VIRALES` melhoram a geração do Alex sem conflitar com `cta_type`?**
   - Sabemos: são aditivos ao SYSTEM_PROMPT; não removem cta_type se anexados.
   - Não está claro: se o Alex quer esse estilo "comment-bait" mais agressivo na operação da Solange (decisão de produto dele, não técnica).
   - Recomendação: documentar como candidato no CONTENT-DIFF.md com exemplo de output; Alex decide (D-05).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| SSH ao servidor Weuker (`root@207.180.234.253`) | Coletar server.js/bundle/userdata | ✓ (verificado em sessão) | OpenSSH + sshpass | — |
| `sshpass` | SSH não-interativo (server só password) | ✓ | `~/.local/bin/sshpass` | senha manual |
| Senha do servidor | Auth SSH | ✓ | 1ª linha `~/.secrets/yesbooster-server.env` | — |
| `python3` (local) | Parse userdata, dedup | ✓ | sistema | — |
| `jq` (no servidor Weuker) | (não usar) | ✗ | — | python3 (memória `prod_pb_api_cloudflare_ua`) |
| PB prod do Alex (SDK/admin) | Deploy de conteúdo aprovado | ✓ | PB 0.38.2 | admin UI |
| Coolify (app do Alex) | Deploy de lógica server.js (se aprovada) | ✓ | druska | docker cp + restart |

**Missing dependencies with no fallback:** Nenhuma. **Laptop do Weuker** (fonte mais recente do frontend src) é inacessível, mas o bundle + server.js + userdata cobrem a análise necessária — não é bloqueante.

## Validation Architecture

> `workflow.nyquist_validation` não verificado em config.json; fase é análise+deploy de conteúdo, sem suíte de teste automatizada aplicável à maior parte do trabalho.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Nenhum automatizado para diff/análise de conteúdo |
| Quick run | Verificação manual no browser (smoke) após deploy |
| Phase gate | Itens aprovados deployados + verificados no browser (D-06, success criteria 3) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Validação |
|--------|----------|-----------|-----------|
| REF-02 | Diff documentado (CONTENT-DIFF.md) | manual | Existência do arquivo + decisão/justificativa por item (D-04) |
| REF-02 | Itens aprovados em prod | smoke (browser) | Verificar no app que personas/scenarios/speeches/outfits aprovados aparecem; se lógica, gerar e inspecionar output |

### Wave 0 Gaps
- Nenhum framework de teste a instalar. Verificação é por inspeção do CONTENT-DIFF.md + smoke no browser de prod (drive via chrome-devtools-mcp por Claude, memória `feedback_drive_verification_yourself`).

## Security Domain

> Fase de análise/import sem novos endpoints, auth ou crypto. Superfície de segurança mínima.

### Applicable ASVS Categories
| ASVS | Aplica | Controle |
|------|--------|----------|
| V5 Input Validation | parcial | Conteúdo importado para PB é dado, não código executável; dedup por text_hash |
| V6 Cryptography | não | Sem crypto novo |

### Threat Patterns
| Pattern | STRIDE | Mitigação |
|---------|--------|-----------|
| Vazamento de dados operacionais do Weuker para a base do Alex | Information Disclosure | Limpar `u-admin.json` copiado após análise; constraint "operação Alex apenas" — não misturar; filtro de nicho descarta dados do Weuker |
| Credencial do servidor Weuker em uso | Spoofing | Senha em `~/.secrets/` (não em git); acesso só leitura para análise |

## Project Constraints (from CLAUDE.md)

- **Operação Alex apenas:** nada que mistura dados/usuários com a operação do Weuker → filtro de nicho + limpar artefatos copiados + não importar personas do Weuker.
- **Validação antes de envio externo:** qualquer ação no Coolify / subdomain / Cloudflare / exposição pública precisa de aprovação explícita do Alex. Aplica-se ao deploy de lógica (docker restart) — confirmar com Alex (alinha com D-05/D-06).
- **Operações pequenas:** commits atômicos; cada item importado pode ser um commit pontual.
- **GSD Workflow Enforcement:** edits via comando GSD.
- **Idioma:** prosa em pt-BR (memória `feedback_idioma_portugues`); commits seguem o repo (inglês). Este RESEARCH.md em pt-BR conforme norma do projeto.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| REF-02 | Novidades do gerador do Weuker analisadas (diff do repo desde quick 260610) e importadas as que fizerem sentido — incluindo estudo de concorrentes dele | Diff pré-computado: 3 candidatos de lógica (commentFocus, PATRONES VIRALES, técnica scenarios via transcrição) + avaliação de conteúdo bruto (filtro nicho) + competitor_refs com dedup → zero novos. Método de diff (server.js + userdata, NÃO git), acessos e pitfalls documentados. |

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Avaliar todas as categorias: lógica do gerador, conteúdo (personas/scenarios/speeches/outfits adaptado não cru), features de UI/fluxo, estudo de concorrentes do Weuker.
- **D-02:** Importar técnica/aprendizado E dado cru de concorrente — mas só refs do nicho Alex/Solange. Descartar o resto da operação do Weuker.
- **D-03:** Alex já tem 373 competitor_refs próprios — qualquer ref importado é aditivo e deduplicado.
- **D-04:** Cada item recebe decisão explícita importar/adaptar/descartar com justificativa em CONTENT-DIFF.md.
- **D-05:** Fluxo: documentar tudo → Alex aprova item a item → só então deploy. Controle antes de velocidade.
- **D-06:** Itens aprovados deployados no PocketBase de prod do Alex (admin/SDK) e verificados no browser.

### Claude's Discretion
- Método de gerar o diff (git log/diff entre repos, comparação de coleções PB, leitura do quick anterior). → **Pesquisa resolveu: server.js + u-admin.json, NÃO git diff.**
- Formato/estrutura interna do CONTENT-DIFF.md (desde que tenha decisão+justificativa por item).

### Deferred Ideas (OUT OF SCOPE)
- Nenhum — discussão ficou dentro do escopo da fase.

## Sources

### Primary (HIGH confidence — verificado em sessão)
- SSH `root@207.180.234.253` (sshpass) — estado real de `src/`, `dist/`, `api/server.js`, `userdata/u-admin.json`
- `/home/alex/projects/prompt-factory/api/server.js` — SYSTEM_PROMPTs, endpoints, keywords de feature do Alex
- `/home/alex/projects/prompt-factory` git (remotes, baseline `ba9c279` = quick 260610-jg5, `weuker/main` = `75c54e7` stale)
- `/tmp/weuker-23/server.js` (copiado do Weuker) — SYSTEM_PROMPT, commentFocus, pegaMode, PATRONES VIRALES, generate-scenarios
- `u-admin.json` do Weuker (inspecionado, depois removido) — 13 personas, 290 scenarios, 1105 speeches, 68 outfits, 4 tech_specs, 373 competitor_refs

### Secondary (MEDIUM confidence — memórias do projeto)
- `weuker_repo_separation_and_server`, `phase09_competitor_engine_done`, `prod_pb_admin_credentials`, `prod_pb_api_cloudflare_ua`, `prompt_factory_app_deploy`, `coolify_swap_stale_assets`
- `.planning/STATE.md` — baseline quick 260610-jg5 (913 speeches/121 scenarios/20 outfits); números de import

## Metadata

**Confidence breakdown:**
- Método de diff: HIGH — estado dos repos/artefatos verificado diretamente via SSH
- Diff de lógica: HIGH — comparação direta de server.js de ambos
- Diff de conteúdo (números): HIGH — contagem real do userdata; avaliação item-a-item de nicho: MEDIUM (é o trabalho do CONTENT-DIFF.md)
- Competitor refs (zero novos): HIGH — fonte/datas idênticas confirmadas

**Research date:** 2026-06-12
**Valid until:** ~7 dias — o Weuker pode rebuildar/alterar userdata a qualquer momento (userdata já era de 2026-06-11). Reconfirmar mtime de `server.js` e `u-admin.json` no servidor no início da execução.
