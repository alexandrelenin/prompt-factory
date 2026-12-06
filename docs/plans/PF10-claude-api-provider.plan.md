# PF10 — Claude API como provider de IA — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIO: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans. Passos com checkbox (`- [ ]`).

**Objetivo:** fazer o prompt-factory gerar falas, legendas, cenários, cenas de imagem, outfits e revisão com o Claude (`claude-opus-5-5`) pela API da Anthropic, no lugar do OpenCode Go (sem crédito desde 06/12/2026).

**Arquitetura:** o `server.js` continua chamando `client.chat.completions.create(...)` nos 6 pontos de geração. Quando o `base_url` do provider ativo é `api.anthropic.com`, o `getProviderClient` devolve um **adaptador** (`api/lib/anthropicChat.js`) com essa mesma interface, que por dentro chama o **SDK oficial** `@anthropic-ai/sdk` (Messages API) e devolve a resposta no formato que as rotas já leem (`choices[0].message.content`, `finish_reason`). Nada de camada de compatibilidade OpenAI da Anthropic: a própria doc diz que ela é para teste, não para produção, e ela recusa `json_object` e `temperature < 1`. O vigia da chave (`providerWatch.js`) passa a conferir a chave da Anthropic com `models.list` do SDK.

**Stack:** Node 20 (ESM), Express, `openai@^4` (continua para o OpenCode), `@anthropic-ai/sdk` (novo), PocketBase 0.38 (`ai_providers`).

**Spec:** a conversa de 06/12/2026 com o Alex: "vamos usar o claude api"; US$ 200 em créditos de API (US$ 100 vencem em 06/12, US$ 100 em janeiro). O diagnóstico do cadastro `claudeAPI` (id `0ld20hlz3n4sd4l`) está na seção "Estado de partida".

## Estado de partida (06/12/2026, medido)

- `ai_providers` em prod: `OpenCode Zen (Alex)` (`yyqhceoea3jxrwv`, ativo, `minimax-m3`, `OPENCODE_GO_API_KEY`) e `claudeAPI` (`0ld20hlz3n4sd4l`, **desativado em 06/12** por segurança, `model: "Opus 5.5"` ❌, `base_url: "https://api.anthropic.com"`, `env_key_name: "ANTHROPIC_API_KEY"`).
- `getActiveProvider` pega `perPage=1` **sem ordenação**: com dois providers ativos para o mesmo tipo, qual deles roda fica indefinido. Regra daqui pra frente: **um único provider ativo**.
- As 6 chamadas (`server.js` ~510, ~691, ~846, ~978, ~1215, outfits ~1260) mandam `temperature` 0–0.95, `max_tokens` 350–8000 e `response_format` `json_schema` (strict) ou `json_object`.
- `ANTHROPIC_API_KEY` **não existe** no container de prod.

## Restrições globais

- Modelo: `claude-opus-5-5` (pedido do Alex: "Opus 5.5"). Sem `temperature`/`top_p` (o Opus 5.5 recusa com 400). Sem o parâmetro `thinking` (no Opus 5.5 ele fica sempre ligado; mandar `disabled` dá 400).
- `output_config.effort: "medium"` explícito (é o padrão do Opus 5.5, fixado para não mudar sozinho).
- `max_tokens` enviado à Anthropic = `max(params.max_tokens, 16000)`: o raciocínio conta dentro do `max_tokens`, e o teto de 350 do revisor truncaria. É teto, não gasto.
- Recusa: `client.beta.messages.create` com `betas: ["server-side-fallback-2026-07-01"]` e `fallbacks: "default"` (se o Opus 5.5 recusar, a API refaz a chamada num modelo de reserva).
- `User-Agent` não se aplica (é `api.anthropic.com`, sem Cloudflare nosso no meio).
- A chave **não passa pelo Claude**: o Alex cria no Console e cola ele mesmo no Coolify e em `~/.secrets/anthropic-pf.env`.
- Push na `main` deploya a prod (webhook). **Push OU API, nunca os dois.** Nada de ação externa sem o "pode ir" do Alex (Coolify, PB de prod, push).
- `storage.js` e o front não mudam.

## Revisão: pontos de atenção

1. **Schema rejeitado pelo structured outputs da Anthropic** (alguma palavra-chave dos 6 schemas `json_schema` fora do subconjunto suportado): a rota deve dar erro claro (400 da Anthropic no corpo do 500), nunca JSON vazio. Teste na Task 1 (erro da API repassado) e smoke real na Task 3 com os schemas de verdade.
2. **Resposta truncada** (`stop_reason: "max_tokens"`): tem que virar `finish_reason: "length"`, para as rotas tratarem como lote falho e tentarem de novo. Teste na Task 1.
3. **Recusa da cadeia inteira** (`stop_reason: "refusal"`): `finish_reason: "content_filter"` e `message.refusal` preenchido, que as rotas já tratam como erro. Teste na Task 1.
4. **`json_object` chegando no adaptador** (algum caminho com `supportsStructuredOutput` falso): erro explícito no adaptador, nunca a chamada à API. Teste na Task 1.
5. **Vigia da chave conferindo o provider antigo**: o vigia confere ao subir; por isso a troca no PB vem **antes** do deploy (Task 5), para o boot já conferir a chave da Anthropic. Teste de 401 → `auth_failed` na Task 2.

---

### Task 1: Adaptador Anthropic com interface `chat.completions.create`

**Arquivos:**
- Criar: `api/lib/anthropicChat.js`
- Criar: `api/__tests__/anthropicChat.test.js` (mesmo estilo do `providerWatch.test.js`: `node:assert`, runner `test()` próprio, `node api/__tests__/anthropicChat.test.js`)
- Modificar: `api/package.json` (dependência `@anthropic-ai/sdk`, versão atual do npm)

**Interfaces:**
- Produz: `isAnthropicBaseURL(url: string): boolean` (true quando o host é `api.anthropic.com`)
- Produz: `createAnthropicChatClient({ apiKey, baseURL, client? }): { chat: { completions: { create(params) } } }`. O `client` opcional (falso nos testes) substitui o `new Anthropic({ apiKey, baseURL })`.
- `create(params)` recebe o formato OpenAI que as rotas já usam (`model`, `messages`, `temperature`, `max_tokens`, `response_format`) e devolve `{ choices: [{ message: { content: string, refusal: string|null }, finish_reason: 'stop'|'length'|'content_filter' }], usage: { prompt_tokens, completion_tokens } }`.

- [ ] **Passo 1: testes que falham.** Com um `client` falso que grava a chamada a `beta.messages.create`:
  - `mensagens system viram o campo system`: entrada `[{role:'system',content:'A'},{role:'user',content:'B'}]` → chamada com `system: 'A'`, `messages: [{role:'user',content:'B'}]`.
  - `json_schema vira output_config.format`: `response_format: {type:'json_schema', json_schema:{name:'x', strict:true, schema:S}}` → `output_config: { effort: 'medium', format: { type: 'json_schema', schema: S } }`.
  - `não manda temperature e sobe max_tokens`: `temperature: 0.9, max_tokens: 350` → a chamada não tem `temperature` e tem `max_tokens: 16000`; com `max_tokens: 20000`, manda `20000`.
  - `liga o fallback de recusa`: a chamada tem `betas: ['server-side-fallback-2026-07-01']` e `fallbacks: 'default'`.
  - `json_object é recusado no adaptador`: `response_format: {type:'json_object'}` → `create` rejeita com mensagem contendo `json_object`, e o `client` falso não é chamado.
  - `end_turn → stop`: resposta `{content:[{type:'thinking',thinking:''},{type:'text',text:'{"a":1}'}], stop_reason:'end_turn', usage:{input_tokens:10,output_tokens:5}}` → `choices[0].message.content === '{"a":1}'`, `finish_reason === 'stop'`, `refusal === null`, `usage.prompt_tokens === 10`.
  - `max_tokens → length`: `stop_reason:'max_tokens'` → `finish_reason === 'length'`.
  - `refusal → content_filter`: `stop_reason:'refusal', stop_details:{category:'cyber', explanation:'X'}` → `finish_reason === 'content_filter'`, `message.refusal === 'X'` (sem `explanation` → `'refusal'`).
  - `erro da API sobe intacto`: o `client` falso lança `Error('400 schema')` → `create` rejeita com a mesma mensagem.
  - `isAnthropicBaseURL`: `https://api.anthropic.com` e `https://api.anthropic.com/v1/` → true; `https://opencode.ai/zen/go/v1` → false; `''`/`undefined` → false.
- [ ] **Passo 2:** `node api/__tests__/anthropicChat.test.js`, todos FAIL (módulo inexistente).
- [ ] **Passo 3:** `cd api && npm install @anthropic-ai/sdk` e implementar `api/lib/anthropicChat.js`. O `model` vem do `params.model` (é o do registro no PB). Texto = concatenação dos blocos `type === 'text'` (ignora `thinking` e `fallback`).
- [ ] **Passo 4:** rodar de novo: todos PASS. Rodar também `node api/__tests__/providerWatch.test.js` e `node api/__tests__/v1.test.js`: continuam PASS.
- [ ] **Passo 5: commit** `feat(api): adaptador Anthropic (SDK oficial) com a interface chat.completions`

### Task 2: Ligar o adaptador no server e no vigia da chave

**Arquivos:**
- Modificar: `api/server.js`: `inferStructuredOutputSupport` (~85), `getActiveProvider` (~150), `getProviderClient` (~190)
- Modificar: `api/lib/providerWatch.js` (~50, a conferência da chave)
- Modificar: `api/__tests__/providerWatch.test.js`

**Interfaces:**
- Consome: `isAnthropicBaseURL`, `createAnthropicChatClient` (Task 1).
- Produz: `createProviderWatch({ ..., anthropicFactory = (apiKey, baseURL) => new Anthropic({ apiKey, baseURL }) })`. Para provider Anthropic, a conferência chama `anthropicFactory(...).models.list({ limit: 1 })`: sucesso → `ok`; `Anthropic.AuthenticationError`/`PermissionDeniedError` → `auth_failed` com `error: 'HTTP 401'`/`'HTTP 403'`; outro erro → `error`. Provider não Anthropic segue no `fetchFn` de hoje, sem mudança.

- [ ] **Passo 1: testes que falham** em `providerWatch.test.js`, com `provider.baseURL = 'https://api.anthropic.com'` e `anthropicFactory` falso:
  - `anthropic: models.list ok → status ok e fetchFn não é chamado`.
  - `anthropic: AuthenticationError → auth_failed e manda o aviso 🔴` (use um erro com `status: 401` criado pela classe do SDK, ou um falso que o `instanceof` aceite. Se o construtor do SDK atrapalhar, decida pelo `err.status` 401/403 e teste assim).
- [ ] **Passo 2:** rodar: os dois FAIL; os testes antigos seguem PASS.
- [ ] **Passo 3:** implementar no `providerWatch.js`. No `server.js`: `inferStructuredOutputSupport` devolve `true` para base Anthropic; `getProviderClient` devolve `createAnthropicChatClient({ apiKey: provider.apiKey, baseURL: provider.baseURL })` para base Anthropic (cliente criado **uma vez por provider**, guardado num `Map` por `baseURL+apiKey`, como o cache que já existe para o provider).
- [ ] **Passo 4:** os três arquivos de teste PASS; `node --check api/server.js` sem erro; `cd api && node -e "import('./server.js')"` sobe sem crash de import (Ctrl+C depois do log de porta; sem `.env` pode reclamar de PB, e isso é aceitável).
- [ ] **Passo 5: commit** `feat(api): provider Anthropic no getProviderClient e no vigia da chave`

### Task 3: Smoke real contra a API (gasta centavos; precisa da chave local)

**Arquivos:**
- Criar: `api/scripts/smoke-anthropic.mjs`

**Interfaces:**
- Consome: `createAnthropicChatClient` (Task 1). Lê `ANTHROPIC_API_KEY` de `~/.secrets/anthropic-pf.env` (o Alex cria esse arquivo; a chave não passa pelo Claude).

- [ ] **Passo 1:** o script tira os **schemas reais** do `server.js`: extrair os 6 objetos `json_schema` para constantes exportadas num módulo `api/lib/schemas.js` (só mover, sem mudar o conteúdo; o `server.js` passa a importar dali). Commit separado: `refactor(api): schemas de geração em lib/schemas.js`, com os testes da Task 1/2 PASS.
- [ ] **Passo 2:** para cada schema, uma chamada `create` com `model: 'claude-opus-5-5'`, um system curto e um user pedindo 2 itens. Imprime por schema: `OK`/`ERRO <mensagem>`, `finish_reason`, `JSON.parse` ok, tokens. Rodar: `set -a; . ~/.secrets/anthropic-pf.env; set +a; node api/scripts/smoke-anthropic.mjs`.
- [ ] **Passo 3:** esperado: 6× `OK`, `finish_reason=stop`, JSON válido. Se algum schema der 400, **parar e reportar** qual palavra-chave a Anthropic recusou: mudar o schema muda a geração, e isso é decisão do Alex.
- [ ] **Passo 4: commit** `test(api): smoke dos 6 schemas contra a API da Anthropic`

### Task 4: Chave no Coolify (o Alex faz)

- [ ] O Alex cria a chave em platform.claude.com → API keys (na organização onde estão os créditos) e adiciona `ANTHROPIC_API_KEY` no app `marv90lu59ix8894wbjzqaqe` do Coolify do Contabo, como **runtime** (não build-time). Ainda não deploya.
- [ ] Conferir (sem mostrar o valor): `ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT key,is_runtime,is_buildtime FROM environment_variables WHERE key='ANTHROPIC_API_KEY' AND is_preview=false\""` → 1 linha `t|f`.

### Task 5: Troca no PB e deploy (precisa do "pode ir" do Alex)

Ordem pensada para o vigia conferir a chave nova já no boot. Enquanto isso, a prod já está quebrada (OpenCode sem crédito), então a janela entre a troca e o deploy não piora nada.

- [ ] **PB** (superuser, `docs/ESTADO.md` linha ~130): PATCH `ai_providers/yyqhceoea3jxrwv` `{"is_active": false}`; PATCH `ai_providers/0ld20hlz3n4sd4l` `{"model": "claude-opus-5-5", "base_url": "https://api.anthropic.com", "is_active": true}`. Conferir que só 1 registro tem `is_active=true`.
- [ ] **Deploy:** `git push origin main` (só push, nenhuma chamada à API). Fila: `is_webhook=t`, `status=finished`; `docker ps | grep marv90lu59ix8894wbjzqaqe` → 1 container.
- [ ] **Saúde:** `curl -s -A pf/1.0 https://prompt-factory.readclarito.com/api/health` → `provider.name: "claudeAPI"`, `model: "claude-opus-5-5"`, `provider.ok: true`, `key.status: "ok"`.
- [ ] **Geração real:** no app (hard refresh antes, ver memória "legenda materializada no browser"), gerar um lote pequeno de falas e de legendas. Conferir no Console da Anthropic que o uso apareceu.
- [ ] **Rollback** (se a geração falhar e não der para corrigir na hora): PATCH `claudeAPI` `is_active:false`. Isso não traz a geração de volta (o OpenCode está sem crédito), só tira o Claude da frente; o código novo não atrapalha provider OpenAI.

### Task 6: Documentação

- [ ] `docs/ESTADO.md`: linha do provider (claudeAPI / `claude-opus-5-5`, com o comando do `/api/health` como prova); `docs/BACKLOG.md`: tirar/fechar o que citar o OpenCode como provider e registrar a regra de "1 provider ativo" (o `getActiveProvider` sem ordenação continua sendo um risco, item separado); `CLAUDE.md` do projeto: `ANTHROPIC_API_KEY` na lista de envs runtime; `api/env.example`: adicionar `ANTHROPIC_API_KEY=`.
- [ ] Commit `docs: provider de IA passa a ser a Claude API (PF10)`. Vai junto com o push da Task 5 ou num push seguinte (cada push gera um deploy; juntar evita um deploy à toa).
