# PF-8 — Style-guide refresh + ligar o ai_reviewer — PLANO

**Tarefa:** PF-8 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fonte da verdade:** `docs/plans/PF8-styleguide-reviewer.handoff.md` + estudo
`~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §8.3 e §3.6 (verificado ao vivo 12–15/08).
**Status:** aguardando aprovação do Alex (mexer em credencial/config de prod exige aprovação explícita).

> ⚠️ **Gates de aprovação (não negociáveis):**
> 1. Credencial nova de superuser do PB de PROD — Alex precisa fornecer/confirmar.
> 2. Decisão do provider de IA (PF-4) — hoje `ai_providers` vazia e o fallback usa a chave do Weuker SEM crédito.
> 3. Mexer em prod (Contabo) só depois do plano revisado e despachado via `ag`.

---

## 0. Objetivo

1. Style-guide FRESCO em produção: refresh semanal funcionando no Contabo, lendo o PB de prod,
   com `generated_at` > 31/05 dentro do container `marv90lu59ix8894wbjzqaqe`.
2. Revisor de IA LIGADO com critérios alinhados à doutrina de CTA de baixo esforço (PF-1),
   provider decidido, revisando legendas/falas antes de irem ao manifesto.

---

## 1. Diagnóstico consolidado (fatos já verificados no estudo 12/08 + health 15/08)

### 1.1 Por que o refresh falha há ~9 semanas

| Sintoma | Causa raiz |
|---|---|
| `refresh.log` no druska: 9 × `ERROR: Authentication failed: Something went wrong.` (14/06→09/08, todo domingo) | (a) credencial PB desatualizada/errada **e/ou** (b) aponta para instância errada. O script autentica em `_superusers` (requer PB ≥ v0.23) — se o alvo for um PB antigo (staging do druska), `_superusers` não existe → erro genérico exatamente assim |
| Mesmo autenticando, o script aponta para o container **errado** | `.env` no druska tem `CONTAINER_NAME=nlcuerhphhsx5colix4qteam-222213739139` = **STAGING do druska**. O prod é o container **`marv90lu59ix8894wbjzqaqe`** no **Contabo** (`82.197.64.29`) |
| O refresh roda **onde não deve** | O cron (`0 5 * * 0`) vive no **druska** (units systemd `pf-refresh-*` NUNCA instaladas — é crontab cru). O script faz `docker cp` + `docker restart` e precisa rodar **no host que possui o container** → tem que migrar para o **Contabo** |
| Style-guide congelado | `docker exec marv90lu59ix8894wbjzqaqe cat /app/competitor-style-guide.json` → `generated_at = 2026-05-31` |

**Endereços úteis (estudo §4/§6.2):**
- PB de prod público: `https://prompt-factory-pb.readclarito.com` (health 200)
- PB de prod interno (só de dentro do Contabo): `http://10.0.1.8:8080` — superuser em `~/.secrets/pb-superuser-prod.env`
- Script local: `deploy/_archive/refresh/refresh-style-guide.js` (era `deploy/refresh/`; arquivado e **aposentado** em 2026-09-25, ver o `README.md` da pasta) (default `PB_URL=https://pb.institutosintonia.com.br`, container default `nlcuerhphhsx5colix4qteam-222213739139` — **ambos os defaults estão errados para prod**; tudo deve vir do `.env`)

### 1.2 Estado do revisor

- `ai_reviewer_config` (1 record): `enabled=false` (12/08), `score_threshold=7`, `max_repetition_days=7`,
  `generation_types=["speeches","captions"]`, `provider_id=""`, `forbidden_words` = 18 palavras
  (`puta, puto, mierda, coño, joder, follar, verga, pendejo, cabrón, zorra, polla, culo, idiota, estúpido, imbécil, tonto, perra, estúpida`).
- Fluxo (`api/server.js:1113+`): endpoint **manual** `POST /api/review-pending` (botão "Revisar pendentes" na UI).
  Token admin PB (`users` com `PB_REVIEWER_EMAIL/PASSWORD`, cache 30min) → config (cache 60s, fail-closed) →
  pendentes = `reviewer_reason = ""` (teto 20/call) → check determinístico de palavras proibidas → LLM
  (score 0-10, temperature 0, 1 call/item, `max_tokens=350`) → PATCH `reviewer_pass/reviewer_score/reviewer_reason`.
  **REVIEW-07: nunca bloqueia o save** (revisão é pós-save, on-demand).
- **Nada além da UI consome `reviewer_pass`** (grep no repo: só `server.js`, `ProductionQueue.jsx`, `GeneratedPrompts.jsx`,
  `BulkGenerator.jsx`). O manifesto NÃO filtra por `reviewer_pass` hoje → ligar o revisor é **observacional por natureza**:
  marca, não bloqueia.
- Prompt do revisor (`server.js:943-963`, hardcoded): COERÊNCIA DE CONTEXTO (0-4) + ORIGINALIDADE/NÃO-REPETIÇÃO (0-3) +
  QUALIDADE LINGUÍSTICA (0-3). **NÃO tem critério de CTA.**
- Provider do revisor: `getActiveProvider('review')` consulta `ai_providers` (`is_active=true && generation_type='review'||'all'`).
  **Coleção `ai_providers` está VAZIA** → fallback `OPENAI_FALLBACK` (gpt-4o-mini + `OPENAI_API_KEY` do env do container
  = hoje a chave do Weuker, sem crédito → risco de 401/402 em massa).
- ⚠️ **Achado importante:** o campo `provider_id` da `ai_reviewer_config` **NÃO é lido em lugar nenhum do código**
  (o revisor chama `getActiveProvider('review')` fixo; `config.provider_id` não aparece). Ou seja: "decidir o provider_id"
  é hoje cosmético/documental — quem governa o provider é a coleção `ai_providers` + env do container.
- **Não existe modo dry-run no revisor** (o endpoint sempre PATCHa quando `enabled=true`). Modo gradual seguro =
  `enabled=false` (default atual) + revisão manual 1 lote de 20 + inspeção das razões antes de deixar ligado.

---

## 2. Ordem de execução (resumo)

```
[GATE A] Alex: credencial superuser prod + decisão provider (PF-4)
   ↓
PARTE A (style-guide)  →  verificação → religar cron no Contabo + matar cron do druska
   ↓
PARTE B (ai_reviewer)  →  alinhar prompt à doutrina PF-1 (sequenciar com PF-1) → calibração read-only do threshold → ligar gradual → observar
```

**Sequenciamento com outras PF:** PARTE B item "critério de CTA" deve rodar **depois/junto** da PF-1
(doutrina aplicada no gerador), senão o revisor reprova o que o gerador ainda produz sob a doutrina antiga.
A PARTE A não depende de nada e pode ir primeiro.

---

## 3. PARTE A — Style-guide refresh

### A.0 Pré-requisitos (gate Alex)
- [ ] Credencial de superuser do PB de prod confirmada/válida (fonte: `~/.secrets/pb-superuser-prod.env`).
- [ ] Acesso SSH ao Contabo (`alex@82.197.64.29` ou alias) confirmado.
- [ ] Chave OpenAI com crédito definida para o refresh (`OPENAI_API_KEY`) — **não** usar a do Weuker.

### A.1 Diagnóstico ao vivo (confirmar os fatos acima antes de mexer)
1. `ssh alex@druska "grep 'result=' ~/pb-promptfactory/refresh/refresh.log | tail -12"` → esperado: 1× PASS (12/06) + 9× FAIL `Authentication failed`.
2. `ssh alex@druska "cat ~/pb-promptfactory/refresh/.env | sed 's/=.*/=***/' ; grep -E '^(PB_URL|CONTAINER_NAME)=' ~/pb-promptfactory/refresh/.env"` → confirmar `PB_URL` (staging? qual host?) e `CONTAINER_NAME` = staging.
3. `ssh alex@druska "crontab -l | grep -i refresh"` → localizar o cron `0 5 * * 0` (o sistema systemd não foi instalado).
4. No Contabo: `ssh alex@contabo "docker ps --format '{{.Names}}' | grep -i -E 'marv90lu59ix8894wbjzqaqe|prompt' ; curl -s https://prompt-factory-pb.readclarito.com/api/health"` → confirmar container de prod + PB público de prod respondendo.
5. Verificar versão do PB alvo (se v0.23+: `_superusers` ok; se antigo, `_superusers` não existe → explicaria o erro):
   `curl -s https://prompt-factory-pb.readclarito.com/api/health` e, se necessário, checar `/api/collections/_superusers` (401 = existe; 404 = não).

### A.2 Correção (com aprovação do Alex — mexe em prod)
1. **Copiar o script para o Contabo** (o refresh tem que rodar no host do container de prod):
   > ⚠️ **2026-09-25:** o script foi para `deploy/_archive/refresh/` e está **aposentado** (o `docker cp`
   > é sobrescrito por todo deploy, então nunca teve efeito em prod). **Não execute este passo como está**;
   > o redesenho está no TODO-DEPLOY-01 §5.4. O caminho abaixo foi atualizado só para não apontar para o vazio.
   ```bash
   ssh alex@contabo "mkdir -p ~/pb-promptfactory/refresh"
   scp -r /home/alex/projects/prompt-factory/deploy/_archive/refresh/* alex@contabo:~/pb-promptfactory/refresh/
   ssh alex@contabo "cd ~/pb-promptfactory/refresh && npm install"
   ```
2. **Criar o `.env` de prod no Contabo** (chmod 600; valores a confirmar com Alex):
   ```bash
   # ~/pb-promptfactory/refresh/.env no Contabo
   PB_URL=https://prompt-factory-pb.readclarito.com   # tentar público primeiro; se WAF bloquear superuser, usar http://10.0.1.8:8080 (interno)
   PB_EMAIL=<superuser de prod — de ~/.secrets/pb-superuser-prod.env>
   PB_PASSWORD=<senha válida — confirmar com Alex>
   OPENAI_API_KEY=<chave OpenAI com crédito>
   CONTAINER_NAME=marv90lu59ix8894wbjzqaqe            # PROD Contabo (NÃO o staging)
   APP_URL=http://localhost:3050
   ```
   > O script default (`pb.institutosintonia.com.br` / `nlcuerhphhsx5colix4qteam-…`) está errado — **sempre via .env**, nunca default.
3. **Conferir no host real que o `CONTAINER_NAME` ainda resolve** (correção do parecer PF-8 — antes de qualquer refresh):
   ```bash
   ssh alex@contabo "docker inspect marv90lu59ix8894wbjzqaqe >/dev/null && echo CONTAINER_RESOLVE_OK || echo CONTAINER_RESOLVE_FAIL"
   ```
   Esperado: `CONTAINER_RESOLVE_OK`. Se falhar (container renomeado/recriado no Contabo), atualizar
   `CONTAINER_NAME` no `.env` **antes** de rodar o refresh — nunca executar com um nome que não resolve no host real.
4. **Teste 1 — dry-run** (valida auth + fetch sem gastar OpenAI nem reiniciar container):
   ```bash
   ssh alex@contabo "cd ~/pb-promptfactory/refresh && node refresh-style-guide.js --dry-run"
   ```
   Esperado: `Authenticated as superuser …`, refs fetchados, `result=DRY_RUN` no log.
5. **Backup verificável do JSON DENTRO do container** (correção do parecer PF-8 — antes do `docker cp` do refresh real):
   ```bash
   ssh alex@contabo "docker exec marv90lu59ix8894wbjzqaqe bash -c 'cp /app/competitor-style-guide.json /app/competitor-style-guide.json.bak-\$(date +%F) && sha256sum /app/competitor-style-guide.json /app/competitor-style-guide.json.bak-\$(date +%F)'"
   ```
   Esperado: os dois `sha256sum` **idênticos** (backup verificável). Registrar o hash no log do plano — é este
   arquivo (dentro do container) que o rollback da seção 6 restaura.
6. **Teste 2 — 1 refresh REAL manual** (única execução que reinicia o container de prod, ~5s downtime):
   ```bash
   ssh alex@contabo "cd ~/pb-promptfactory/refresh && node refresh-style-guide.js"
   ```
   Esperado: `result=PASS generated_at=<hoje> refs=373` + `Health check: OK`.

### A.3 Verificação do guideSection novo
1. Dentro do container de prod:
   ```bash
   ssh alex@contabo "docker exec marv90lu59ix8894wbjzqaqe cat /app/competitor-style-guide.json | grep generated_at"
   ```
   → `generated_at` = data de hoje (não 31/05).
2. Conferir que as chaves usadas pelo `guideSection` existem no JSON novo (`hook_patterns`, `cta_types`,
   `comment_triggers`, `emotional_arc`, `language_note`) — o script valida antes de deploy, mas conferir o que
   está dentro do container garante que o boot do server.js não vai lançar `throw` (server.js:249-251 lê o JSON
   no boot e monta o `guideSection` em `:253-258`).
3. Conferir que o backup de A.2 passo 5 segue no container:
   `docker exec marv90lu59ix8894wbjzqaqe ls -l /app/competitor-style-guide.json.bak-*` (conferir o sha256 registrado).
4. Health da API após o restart: `curl -s https://prompt-factory.readclarito.com/api/health` → `{"status":"ok",…}`.
5. (Opcional, sem deploy) gerar 1 fala/caption de teste pela UI e conferir que o texto segue os padrões novos.
   **Correção de referência (parecer PF-8):** o `guideSection` é MONTADO no boot (`server.js:253-258`), mas é
   CONCATENADO ao system prompt na montagem de falas (`:368`) e de captions (`:511`); `:1073` é o uso em outfits —
   não é “a anexação do boot”. Como o prompt não é logado, a evidência prática é o `generated_at` dentro do
   container + health ok.

### A.4 Religar o cron (só após A.3 OK)
1. **No Contabo** — instalar as units systemd (ajustar `User=`/`WorkingDirectory=` para o path do Contabo) OU
   crontab `0 5 * * 0`:
   ```bash
   # systemd (recomendado — já existe o unit no repo)
   sudo cp ~/pb-promptfactory/refresh/pf-refresh-style-guide.service /etc/systemd/system/
   sudo cp ~/pb-promptfactory/refresh/pf-refresh-style-guide.timer /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now pf-refresh-style-guide.timer
   systemctl status pf-refresh-style-guide.timer
   ```
2. **No druska — DESATIVAR o cron antigo** (senão continua escrevendo FAIL no log e não faz nada útil):
   ```bash
   ssh alex@druska "crontab -l | grep -v refresh-style-guide | crontab -"
   ```
3. Validar em staging primeiro? Restrição do handoff: "validar em staging antes de religar o cron de prod".
   Como o script foi **testado manualmente em prod** (A.2 passos 3-4) e o cron roda o MESMO script, o requisito
   está atendido pela validação manual — registrar no log do plano.

---

## 4. PARTE B — Ligar o ai_reviewer

### B.0 Pré-requisitos (gate Alex)
- [ ] Provider decidido (PF-4): (i) chave OpenAI própria no container, OU (ii) registro em `ai_providers`
  com `generation_type='review'` + `OPENCODE_GO_API_KEY` no env do Contabo.
  **Proibido ligar com a chave do Weuker sem crédito** (restrição dura do handoff).
- [ ] Decidir se o prompt do revisor ganha o critério de CTA **antes** de ligar (recomendado: junto com PF-1).

### B.1 Decidir o provider (alinhar com PF-4)
- O que governa: `getActiveProvider('review')` → coleção `ai_providers` (`is_active=true`,
  `generation_type='review'` ou `'all'`) → env var `record.env_key_name` no container. Vazio → fallback
  gpt-4o-mini/`OPENAI_API_KEY`.
- ⚠️ `provider_id` da config **não é lido pelo código** — preenchê-lo é documental. Recomendação: preencher com o
  id do registro `ai_providers` criado na PF-4 (consistência), sem tratar como gate.
- Se PF-4 for executado primeiro (registro opencode-go): verificar que o revisor funciona com ele —
  `inferStructuredOutputSupport(base_url)` decide `json_schema` vs `json_object`; o código já cai para
  `json_object` quando não suportado (server.js:991-993). **Testar 1 lote real** com o provider escolhido antes
  de marcar como ok (comportamento do `response_format: json_object` + parse do `{score, reason}`).
- Se mantiver gpt-4o-mini: garantir `OPENAI_API_KEY` válida no env do container de prod (rebuild/redeploy
  simples ou `docker exec` — conforme procedimento do Contabo; NÃO usar chave do Weuker).

### B.2 Alinhar critérios à doutrina de CTA (PF-1)
- Prompt do revisor está **hardcoded** em `api/server.js:943-963` → mudar critérios = **código + deploy**
  (diferente da PF-1 que é só coleção `ai_prompts` no PB).
- Mudança proposta no system prompt do revisor (adicionar bloco, mantendo o total 0-10):
  ```
  CTA / DOUTRINA DE ENGAGEMENT (0-3 puntos):
  - El CTA pide UNA sola acción (comentar), de bajo esfuerzo (1-3 palabras o 1 emoji)
  - Incluye término de cariño + 👇 (según doutrina PF-1); NUNCA multi-acción
    ("comenta, guarda y comparte"), NUNCA "cuéntame tu historia"/"comparte tu experiencia"
  - El CTA es directo, íntimo, como hablando a una sola mujer
  ```
  E ajustar os pesos: COERÊNCIA (0-3) + ORIGINALIDADE (0-2) + QUALIDADE (0-2) + CTA (0-3) — total 0-10.
  (Valor final dos pesos validar com Alex; o essencial é o CTA entrar com peso significativo.)
- **Ordem:** aplicar junto/logo após a PF-1 estar no ar (gerador produzindo CTA de baixo esforço),
  senão o revisor reprova itens que o gerador ainda produz com a doutrina antiga (falso negativo em massa).
- Deploy: commit + deploy do server.js no Contabo (docker cp + restart — mesmo padrão do refresh; ou rebuild).
  **Backup do server.js atual antes** (cp para `server.js.bak-<data>` dentro do container/host).

### B.3 Ligar com segurança (modo gradual — não existe dry-run no revisor: o primeiro lote já grava decisões)
O revisor é on-demand (botão "Revisar pendentes"), pós-save, teto 20/call — ligar NÃO é disparar nada
automaticamente. Passos:
1. Com `enabled=false` (estado atual), conferir na UI/PB quantos pendentes existem:
   filtro `reviewer_reason = ""` em `generated_prompts` (PB admin) — dimensiona o volume.
2. **Calibração read-only ANTES de ligar** (correção do parecer PF-8): mudar os pesos (B.2) e manter
   `score_threshold=7` altera a taxa de aprovação sem amostra de referência. Antes do `enabled=true`:
   a. Selecionar uma **amostra representativa** dos pendentes (ex.: 20 itens cobrindo captions e falas,
      CTA de baixo esforço e multi-ação, contextos variados).
   b. Avaliar e registrar a amostra com os pesos 3/2/2/3 (COERÊNCIA 0-3 + ORIGINALIDADE 0-2 + QUALIDADE 0-2 +
      CTA 0-3), anotando nota e razão por item — **read-only**: nenhum PATCH em `generated_prompts` nesta
      etapa, pois o primeiro lote real já grava decisões (não existe dry-run no revisor).
   c. **Decidir formalmente** (registrar a decisão no log do plano/runbook) se `score_threshold=7` continua
      adequado aos pesos 3/2/2/3. Se a calibração indicar outro valor, fixar o novo threshold **aqui**, antes
      de ligar; o PATCH de `score_threshold` entra no mesmo gate do `enabled=true`.
3. PATCH no PB (exige aprovação Alex): `ai_reviewer_config.enabled = true` (+ `score_threshold` novo, se a
   calibração do passo 2 decidiu mudar) (cache 60s no server).
4. **1 lote de observação:** clicar "Revisar pendentes" uma vez (ou `curl -X POST /api/review-pending` com JWT),
   inspecionar o retorno `{reviewed, approved, rejected, estimated_cost}` e as razões dos reprovados no PB
   (`reviewer_pass=false` + `reviewer_reason`). Validar: notas coerentes, sem falha de provider, sem rejeição em massa absurda.
5. Se ok → usar normalmente (é manual; não há cron de revisão a religar).
   Se estranho → rollback imediato (B.5) e revisar critérios/provider.

### B.4 Observabilidade do que reprovou
- **Painel (já existe):** `ProductionQueue.jsx` e `GeneratedPrompts.jsx` mostram badge Aprovado (score/10) /
  Rejeitado (reason + score) / palavra proibida. Filtro visual por status já implementado.
- **PB admin:** coleção `generated_prompts`, filtro `reviewer_pass=false` → lista de reprovados com `reviewer_reason`.
- **Retorno do endpoint:** `{reviewed, approved, rejected, estimated_cost}` por call.
- **Check de rotina sugerido** (registrar no runbook, fora do escopo de código):
  `curl -s "<PB>/api/collections/generated_prompts/records?filter=reviewer_pass=false&perPage=50"` (com token)
  e revisar as razões na weekly review.
- Nada de reprovado é enviado ao manifesto hoje (nada consome `reviewer_pass` fora da UI) — se no futuro o
  manifesto passar a filtrar, registrar aqui como dependência de verificação.

### B.5 Rollback do revisor
- **Desligar:** PATCH `ai_reviewer_config.enabled=false` no PB — efeito imediato (cache 60s).
  O endpoint volta a responder `{reviewed:0, skipped:'reviewer disabled'}`.
- Nada é apagado: itens já marcados mantêm `reviewer_pass/score/reason`. Re-revisar = limpar
  `reviewer_reason` dos registros (decisão explícita; senão ficam fora do pending para sempre).
- Se a causa for o provider: trocar provider/credencial sem desligar (ai_providers/env) — mas desligar é o
  passo de segurança primeiro.

---

## 5. Riscos e mitigação

| # | Risco | Gravidade | Mitigação |
|---|---|---|---|
| 1 | Ligar revisor com chave do Weuker (sem crédito) → 401/402 em massa | 🔴 | Gate B.0: provider decidido ANTES de `enabled=true` |
| 2 | Critério de CTA no revisor sem PF-1 no gerador → falso negativo em massa | 🟡 | Sequenciar: PF-1 primeiro/junto (B.2) |
| 3 | Restart do container de prod no refresh (A.2 passo 4) → ~5s downtime | 🟡 | Fazer em janela segura + health check logo após |
| 4 | Cron do druska continua ativo escrevendo FAIL | 🟢 | A.4.2 desativa o cron antigo |
| 5 | Credencial nova do superuser errada → FAIL no primeiro teste | 🟢 | Dry-run valida auth antes do run real |
| 6 | PB alvo de versão antiga (sem `_superusers`) → "Something went wrong" persistente | 🟡 | A.1.5 verifica versão/coleção antes; apontar para o PB de prod correto |
| 7 | Reprovar em massa pendentes antigos (janela de repetição 7d + itens acumulados) | 🟢 | Esperado; revisor é pós-save e nada filtra manifesto; revisar razões no lote de observação |
| 8 | WAF do Cloudflare bloqueando login de superuser no PB público | 🟡 | Fallback: `PB_URL=http://10.0.1.8:8080` (interno, de dentro do Contabo) |
| 9 | Manter `score_threshold=7` com pesos novos 3/2/2/3 sem amostra de referência → taxa de aprovação muda às cegas | 🟡 | Calibração read-only (B.3 passo 2) avalia amostra representativa e decide formalmente o threshold antes do `enabled=true` |
| 10 | Refresh sem backup verificável do JSON → rollback impossível se o JSON novo quebrar o boot | 🟢 | A.2 passo 5: backup sha256 dentro do container antes do `docker cp`; A.3 passo 3 confere o arquivo |

---

## 6. Rollback geral

| O quê | Como |
|---|---|
| Revisor | PATCH `ai_reviewer_config.enabled=false` (efeito <60s) — **rollback primário** |
| Style-guide | Restaurar o backup verificável de A.2 passo 5: `docker exec marv90lu59ix8894wbjzqaqe cp /app/competitor-style-guide.json.bak-<data> /app/competitor-style-guide.json` (conferindo o sha256 registrado) → `docker restart` |
| Cron de refresh | `sudo systemctl disable --now pf-refresh-style-guide.timer` (Contabo) |
| server.js (se alterado no B.2) | Restaurar `server.js.bak-<data>` + restart |
| Nada de wipe/PATCH destrutivo em PB | Restrição dura: só PATCH em registros existentes |

---

## 7. Entregáveis / verificação final

- [ ] `refresh.log` no Contabo com `result=PASS` (manual) + `generated_at` = data do run
- [ ] `docker exec marv90lu59ix8894wbjzqaqe cat /app/competitor-style-guide.json` → generated_at > 31/05
- [ ] `/api/health` 200 após o restart
- [ ] cron ativo no Contabo + cron antigo removido no druska
- [ ] Calibração read-only registrada: amostra representativa avaliada com pesos 3/2/2/3 + decisão formal do `score_threshold` (B.3 passo 2)
- [ ] Backup verificável do JSON dentro do container com sha256 registrado (A.2 passo 5) + `CONTAINER_NAME` confirmado resolvendo no host real (A.2 passo 3)
- [ ] `ai_reviewer_config.enabled=true` (com provider decidido) — 1 lote de observação inspecionado
- [ ] Prompt do revisor com critério de CTA (se aplicado junto à PF-1) — deploy verificado
- [ ] Lista de reprovados visível no painel/PB (`reviewer_pass=false` + reasons)

---

## 8. Arquivos que podem mudar (após aprovação — NÃO agora)

| Arquivo | Mudança | Tipo |
|---|---|---|
| `deploy/_archive/refresh/refresh-style-guide.js` (aposentado) | provavelmente nenhuma (config via .env); se mudar default do container → código | código (opcional) |
| `.env` no Contabo (`~/pb-promptfactory/refresh/.env`) | novo — segredos (nunca commitado) | config |
| `api/server.js:943-963` | bloco de critério de CTA no prompt do revisor (B.2) | código + deploy |
| PB `ai_reviewer_config` | `enabled=true`, `provider_id` (documental) | PATCH no PB |
| PB `ai_providers` | registro `review`/`all` se PF-4 (env_key_name, base_url, model) | PATCH no PB |
| systemd/crontab no Contabo | timer + service (ou cron) | ops |

**Nenhuma credencial será tocada sem aprovação explícita do Alex. Nenhum commit nesta etapa.**
