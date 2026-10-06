# 011 — API de leitura para agentes e apps (v1)

**Status:** spec aprovada em conversa (2026-10-06), aguardando revisão do documento.
**Próximo passo:** plano de implementação (superpowers `writing-plans`).

## 1. Objetivo

Outros agentes e apps do Alex pedem dados do prompt-factory e recebem **JSON**. Hoje eles não
têm como: não existe rota de leitura, e os dois JSONs que o app oferece (manifesto de legenda e
JSON-vídeos) são montados **no browser**, em `src/pages/ProductionQueue.jsx`.

Dois pedidos guiam o desenho:

1. **Prompts por página e faixa de datas.** O agente informa a página e as datas e recebe o
   manifesto que o app já exporta (página + legenda), enriquecido com os blocos do prompt.
2. **Bundle da página.** O agente informa a página e recebe página + persona + os dados
   associados (cenários, roupas, falas, technical specs).

Também há leitura simples dos catálogos: páginas, personas, cenários, falas, roupas e
technical specs.

**Consumidores da v1:** os agentes de IA do Alex (Claude Code e agentes em outras máquinas) e
o yesbot/esteira (`82.197.65.46`). Os dois ficam fora do Contabo.

### Fora da v1

- Prompts de imagem (`image_prompts`). As FKs ali são texto, não relação, e `expand` não
  funciona.
- Qualquer escrita.
- Servidor MCP. Pode vir depois como camada fina sobre estas rotas (cada tool = um `GET`).
- Rate limit. A chave tem 32 bytes aleatórios, então não dá para adivinhar, e o Cloudflare já
  fica na frente.
- Cache.

## 2. Decisões tomadas (conversa de 2026-10-06)

| Decisão | Escolha |
|---|---|
| Abordagem | Rotas read-only no Express que já existe. Descartados: acesso direto ao PB (cada agente reimplementaria manifesto e arquétipo, como no espelho Python congelado) e MCP como base (o yesbot não fala MCP) |
| Exposição | Pública em `prompt-factory.readclarito.com/api/v1/*`, com chave por consumidor |
| Bundle | Traz **os dois**: o pool elegível (o que o motor pode usar) e o `usage` (o que foi usado, com contagem) |
| Formato dos prompts | Campos do manifesto de legenda idênticos + blocos do JSON-vídeos + status + refs |
| Imagens | Fora da v1 |

## 3. Fatos que sustentam o desenho (conferidos em 2026-10-06)

- **Dados (PB de prod):** 12 páginas, 597 cenários, 210 roupas, 3.302 falas, 7 technical specs
  e 4.650 `generated_prompts`. Todas as páginas têm `owner` = o usuário admin do Alex
  (`p8ozl48ehimuhqh`). O `production_date` mais recente é 2026-10-14.
- **Relações.** A página só aponta para a persona (`pages.persona_id`). Cenários, roupas e falas
  são escolhidos na hora de gerar, pelo arquétipo da persona e pelo idioma da página
  (`src/lib/promptEngine.js:839-877`). O que foi de fato usado só fica registrado em
  `generated_prompts`, que tem relações reais para `page_id`, `persona_id`, `scenario_id`,
  `speech_id`, `outfit_id` e `technical_id`.
- **Exports de hoje** (`src/pages/ProductionQueue.jsx`):
  - `exportJson` (~578) devolve `{code, page, title, caption, datetime, type:"reel", ai:1}`;
  - `exportVideosJson` (~597) devolve
    `{codigo, titulo, persona, cenario, wardrobe, speech, technical, negative}`.
  - As funções `sceneCode`, `extractCaption`, `getCaption`, `formatDatetimeIso`, `captionTitle`
    e `titleHook` vivem **dentro do componente**.
  - `parsePromptBlocks`, `buildPersonaField` e `buildVideosJson` já são puras, em
    `src/lib/exportUtils.js`.
- **Regras do PB.**
  - Os catálogos (`scenarios`, `outfits`, `speeches`) aceitam list/view com
    `@request.auth.active = true`.
  - As coleções OWNED (`pages`, `personas`, `technical_specs`, `generated_prompts`) exigem
    `role = "admin" || owner = auth.id`.
  - O `createRule` das OWNED e de `image_prompts` é `active = true && body.owner = auth.id`:
    **qualquer usuário ativo pode criar registros próprios**.
- **Fonte das regras:** `deploy/roles/rules.js`, espelhado em `1700000004_api_rules.js`
  (D-11: editar os dois juntos). `image_prompts` fica fora do `rules.js` (é provisionado por
  `scripts/provision-image-collections.py`).
- **Container.** O estágio da API no `Dockerfile` copia só `api/server.js` (e um JSON) para
  `/app`. `api/package.json` e o `package.json` raiz são `"type": "module"`.
- **PB pelo servidor.** O `server.js` fala com o PB por `fetch` cru. `getPbAdminToken()` (~988)
  loga como `PB_REVIEWER_*` (um `users` comum, com escrita) e guarda o token por 30 min.
- **Testes** são scripts Node puros: `node src/lib/__tests__/<x>.test.js`.

## 4. Interface

Base: `https://prompt-factory.readclarito.com/api/v1/`. Todas as rotas são `GET`, devolvem
`application/json` e exigem `Authorization: Bearer pfk_...`.

**Quem chama precisa mandar um `User-Agent` próprio.** O Cloudflare devolve 1010/403 para
`Python-urllib`.

### 4.1 Erros

O corpo é sempre `{"error": {"code": "<slug>", "message": "<texto>"}}`.

| HTTP | code | Quando |
|---|---|---|
| 401 | `unauthorized` | Sem header, formato errado ou chave desconhecida |
| 400 | `bad_request` | Parâmetro inválido (data fora de `YYYY-MM-DD`, `from > to`, `perPage` fora de 1..500, `from`/`to` faltando em `prompts`) |
| 400 | `ambiguous_page` | O `page_name` casa com mais de uma página |
| 404 | `page_not_found` | `:ref`/`page` não casa com nenhuma página |
| 503 | `api_disabled` | `PF_API_KEYS` vazia ou ausente. Fecha por padrão |
| 502 | `upstream_error` | O PB falhou ou não autenticou o leitor. A mensagem não vaza credencial |

### 4.2 Referência de página

Onde a rota pede uma página (`:ref` ou `?page=`), o valor pode ser:

- o **id** do PB (15 caracteres `[a-z0-9]`); ou
- o **`page_name` exato** (URL-encoded).

Primeiro tenta o id, depois o nome. Se o nome casar com mais de uma página, devolve 400
`ambiguous_page` (§4.1). Hoje os 12 nomes são distintos.

### 4.3 Catálogos

| Rota | Coleção | Filtros |
|---|---|---|
| `GET pages` | `pages` | `status` |
| `GET personas` | `personas` | `status`, `archetype` |
| `GET scenarios` | `scenarios` | `status`, `archetype` |
| `GET outfits` | `outfits` | `status`, `archetype` |
| `GET speeches` | `speeches` | `status`, `archetype`, `language` |
| `GET technical-specs` | `technical_specs` | `status` |

- Todas aceitam `page` (número, padrão 1) e `perPage` (padrão 100, máximo 500).
- A resposta é `{items, page, perPage, totalItems, totalPages}`.
- Os itens trazem só **campos de domínio** mais `id`, `created` e `updated`. Saem
  `collectionId`, `collectionName`, `owner` e `expand`.
- Em `pages`, cada item ganha `persona: {id, persona_code, persona_name, archetype}`, com a
  `persona_id` resolvida.
- A ordem segue o campo de código de cada coleção (`page_name`, `persona_code`,
  `scenario_code`, `outfit_code`, `speech_code`, `name`).

### 4.4 Prompts de vídeo

`GET prompts?from=YYYY-MM-DD&to=YYYY-MM-DD[&page=<ref>][&status=a,b]`

- `from` e `to` são obrigatórios e inclusivos sobre `production_date`.
- Sem `page`, vêm todas as páginas.
- Por padrão exclui `rejected`. Com `status=...`, devolve exatamente a lista pedida (valores
  válidos: `generated`, `video_ready`, `posted`, `rejected`).
- A ordem é página → data → minuto do slot → `code` (a mesma do `buildVideosJson`).

```json
{
  "from": "2026-10-10", "to": "2026-10-14",
  "page": {"id": "9301fztll2qca15", "page_name": "El Caballero"},
  "count": 35,
  "items": [{
    "code": "c_abc123def456ghi", "page": "El Caballero", "title": "¿…?", "caption": "…",
    "datetime": "2026-10-14T19:30", "type": "reel", "ai": 1,
    "status": "video_ready", "production_date": "2026-10-14", "post_slot": "19:30#1",
    "persona": "@handle\n…", "cenario": "…", "wardrobe": "…", "speech": "…",
    "technical": "…", "negative": "…",
    "refs": {"page_id": "…", "persona_id": "…", "scenario_id": "…", "outfit_id": "…",
             "speech_id": "…", "technical_id": "…"}
  }]
}
```

- **Os 7 primeiros campos têm o mesmo valor que o `exportJson` do app produz para o mesmo
  registro.** É a garantia de paridade (§6).
- `persona` segue o `exportVideosJson`: `buildPersonaField(persona)` quando a persona existe,
  senão o bloco `persona` do `final_prompt`.
- O resto vem de `parsePromptBlocks(final_prompt)`.
- `page` no topo é `null` quando não houve filtro de página.

### 4.5 Bundle da página

`GET pages/:ref[?from=YYYY-MM-DD&to=YYYY-MM-DD]`

```json
{
  "page": { "...campos de domínio da página..." },
  "persona": { "...todos os campos de domínio da persona..." },
  "pool": {
    "rule": "archetype=<arquétipo>; language=<idioma>",
    "scenarios": [ {"...": "...", "match": "archetype"} ],
    "outfits":   [ {"...": "...", "match": "generic"} ],
    "speeches":  [ {"...": "...", "match": "archetype"} ],
    "companion_speeches": [ {"...": "...", "speech_role": "filha"} ],
    "technical_specs": [ {"...": "..."} ]
  },
  "pool_counts": {"scenarios": 0, "outfits": 0, "speeches": 0, "companion_speeches": 0, "technical_specs": 0},
  "usage": {
    "from": null, "to": null, "prompts": 412,
    "scenarios": [{"id": "…", "code": "…", "name": "…", "count": 12, "in_pool": true}],
    "outfits": [], "speeches": [], "technical_specs": []
  }
}
```

**`pool`: o que o motor *pode* usar nesta página.** A regra é a mesma do `generateSlotPrompt`,
extraída para uma função pura (§5.1), não reescrita:

- **cenários e roupas:** `status = active` e arquétipo = arquétipo da persona. Se não houver
  nenhum, os genéricos (sem arquétipo). `match` diz de qual camada veio cada item.
- **falas:** `status = active`, `language` = idioma da página, sem as de acompanhante. Junta as
  do arquétipo com as genéricas, que no motor completam a lista quando as do arquétipo acabam.
  `match` distingue as duas.
- **`companion_speeches`:** falas de acompanhante ativas no idioma da página, com
  `speech_role`.
- **`technical_specs`:** todas as specs com `status = active` (ou sem status). O motor escolhe a
  spec pelo tipo do cenário sorteado (`pickCompatibleTechSpec`), não pelo arquétipo.
- O pool é o **limite superior**. Na geração, o motor ainda filtra por emoção e formalidade do
  slot, deduplica etc. A doc da API diz isso.

**`usage`: o que de fato saiu.**

- Agrega os `generated_prompts` da página (dentro de `from`/`to`, se vierem; senão o histórico
  todo), sem filtro de status.
- Ordena por `count` decrescente.
- `in_pool: false` marca item usado que saiu do pool (inativado ou com arquétipo trocado). Os
  dados desses itens vêm por id, porque eles não estão no pool.
- O nome vem do campo de nome de cada coleção: `scenario_name`, `outfit_description` (cortado
  em 80 caracteres), `speech_text` (cortado em 80) e `name`.

## 5. Componentes

### 5.1 `src/shared/`: código puro compartilhado (front + API)

Regras do diretório: sem React, sem SDK do PocketBase, sem `window`/`navigator` em nível de
módulo. Ele tem um `package.json` próprio `{"type": "module"}`. No container, o diretório fica
em `/src/shared`, fora do `/app`, e sem esse arquivo o Node trataria os `.js` como CommonJS.

| Arquivo | Conteúdo | Origem |
|---|---|---|
| `src/shared/manifest.js` | `sceneCode`, `extractCaption`, `getCaption`, `formatDatetimeIso`, `captionTitle`, `titleHook`, `slotMinutes`, `buildManifestItem(prompt, pageName)` → os 7 campos; `buildPromptItem(prompt, {pageName, persona})` → o item completo de §4.4 | Movidas de `ProductionQueue.jsx`. `pbDateOnly` (pura, sem imports) passa para `src/shared/dates.js`, e `src/lib/dates.js` reexporta |
| `src/shared/blocks.js` | `parsePromptBlocks`, `buildPersonaField` | Movidas de `exportUtils.js`, que passa a reexportar. Os imports atuais continuam valendo |
| `src/shared/personaText.js` | `personaAppearance` | Movida de `src/lib/personaText.js`, que passa a reexportar |
| `src/shared/pool.js` | `eligiblePool({page, persona, scenarios, outfits, speeches, technicalSpecs})` → `{scenarios, outfits, speeches, companionSpeeches, technicalSpecs}` com `match`; mais `isCompanionSpeech` e `speechRole` | Extraída das linhas 839-877 do `promptEngine.js` |

- O `ProductionQueue.jsx` importa de `src/shared/manifest.js` e para de definir essas funções
  localmente. O comportamento do botão de export não muda.
- O `promptEngine.js` passa a montar seus pools a partir de `eligiblePool`. A ordem e o
  conteúdo dos pools não podem mudar, e um teste garante isso (§6).
- Se a extração encostar em algo que não é puro, isso vira achado e a extração para; não
  contorna.

### 5.2 `api/v1.js`: roteador

- `createV1Router({ keys, pbFetch, now })` → `express.Router()`, montado em `server.js` com
  `app.use('/api/v1', createV1Router(...))`.
- As dependências entram por injeção para os testes rodarem sem rede.
- Importa `../src/shared/*.js`. No repo esse caminho resolve para `src/shared`; no container,
  `/app/../src/shared` = `/src/shared`.
- O middleware de chave roda antes de tudo (§5.3).
- **Acesso ao PB:**
  - um `pbFetch` com o token do usuário `api-reader`, cache de 30 min e relogin em 401, no
    mesmo padrão do `getPbAdminToken`;
  - generalizar o helper atual para `getPbToken(email, password)` é aceitável, desde que o
    reviewer continue igual;
  - as listas paginam até o fim com `perPage=500`.
- **Bundle:**
  - pré-filtra no PB (`status`, arquétipo ou vazio, idioma) só para reduzir volume. O filtro do
    PB tem que ser **superconjunto** do que `eligiblePool` aceita;
  - quem decide é `eligiblePool`.
- **Usage:** busca os `generated_prompts` da página com `fields` limitado às relações, conta em
  memória e resolve por id os itens que não estão no pool.
- **Log:** uma linha por request, no formato `[api/v1] <consumidor> <rota> <status> <ms>`,
  sem chave e sem query de PB.

### 5.3 Chaves

- **Formato:** `pfk_` + 32 bytes aleatórios em base64url.
- **Env runtime** `PF_API_KEYS="yesbot:<sha256hex>,agentes:<sha256hex>"`. Na prod fica só o
  hash.
- **Verificação:**
  1. tira o `Bearer `;
  2. calcula o sha256;
  3. compara com cada hash usando `crypto.timingSafeEqual`;
  4. o nome do consumidor que casou vai para `req.apiConsumer`.
- `PF_API_KEYS` vazia ou ausente → 503 `api_disabled` em todas as rotas `/api/v1/*`.
- **Script `scripts/api-key.mjs <nome>`:** gera a chave e imprime a chave pura (uma vez) e a
  linha `nome:hash` para colar na env.
  - A chave pura vai para `~/.secrets/pf-api-key-<nome>-<ambiente>`.
  - Staging e prod têm chaves **diferentes**.
- **Revogar:** tira a entrada da env e dá restart no app. Basta restart porque não muda domínio;
  deploy não é necessário.

### 5.4 PocketBase: papel `reader` e usuário `api-reader`

Migration nova `1700000022_reader_role.js`, espelhada em `deploy/roles/rules.js` (D-11):

1. Acrescenta `reader` aos valores do select `users.role` (`admin`, `funcionario`, `reader`).
2. `listRule`/`viewRule` das OWNED (`pages`, `personas`, `technical_specs`,
   `generated_prompts`):
   `@request.auth.active = true && (@request.auth.role = "admin" || @request.auth.role = "reader" || owner = @request.auth.id)`.
3. **Fecha a criação para o reader.** Acrescenta `&& @request.auth.role != "reader"` ao
   `createRule` das OWNED e de `image_prompts`. Sem isso, o reader poderia criar registros
   próprios e depois editá-los.
4. Os catálogos não mudam: o reader já lê com `active = true`, e a escrita já exige admin.
5. O `down` reverte os três itens.

**Auditoria obrigatória antes de aplicar.** Listar as regras de create/update/delete de
**todas** as coleções do banco alvo e confirmar que nenhuma deixa o `reader` escrever.
`ai_prompts`, `ai_providers`, `ai_reviewer_config` e `export_templates` usam
`role = "admin"`, o que já está OK. Coleção nova ou regra diferente do esperado = parar e
reportar.

- **Usuário:** `api-reader` (`role=reader`, `active=true`), um por banco.
- **Credenciais:**
  - local: `~/.secrets/pb-api-reader-{staging,prod}.env`;
  - no app: envs runtime `PB_API_READER_EMAIL` e `PB_API_READER_PASSWORD`.
- **Prova de que é só leitura:** com o token do `api-reader`, o `create` em `pages` e o `update`
  em `scenarios` precisam devolver 400/403. Isso entra no `deploy/roles/smoke-test.js` ou num
  smoke dedicado.

### 5.5 `Dockerfile`

No estágio da API, acrescentar:

```dockerfile
COPY src/shared /src/shared
COPY api/v1.js ./
```

O `src/shared/package.json` vai junto no `COPY`.

### 5.6 Documentação

- **`docs/API.md`**, escrito para agentes:
  - URL base, auth e o `User-Agent`;
  - cada rota com um `curl` e um JSON de exemplo real, encurtado;
  - a semântica de `pool` e `usage`, com a ressalva de "limite superior";
  - os erros.
- Uma linha nova no `docs/ESTADO.md` com o comando que prova que a API está de pé (`curl` com
  chave → 200 e `count`).
- Uma menção no `CLAUDE.md` do projeto: as envs novas e o ponteiro para `docs/API.md`.

## 6. Testes

Todos em Node puro, no padrão do repo.

| Teste | Prova |
|---|---|
| `src/shared/__tests__/manifest.test.js` | Para fixtures cobrindo `caption` persistida, a legenda legada no `final_prompt` (os dois marcadores), sem pergunta, com `¿…?` e com `?` simples, `buildManifestItem` dá o mesmo resultado que a implementação antiga. Ela é copiada para o teste como **oráculo congelado** antes de ser removida do componente |
| `src/shared/__tests__/pool.test.js` | `eligiblePool` com fixtures: arquétipo com e sem match, genéricos, idioma diferente, falas de acompanhante, inativos. Mais a paridade: o `generateSlotPrompt` sorteia só de dentro do pool retornado |
| `src/lib/__tests__/*` existentes | Continuam passando. `exportUtils.test.js` e `exportVideos.test.js` mostram que o reexport não quebrou nada |
| `api/__tests__/auth.test.js` | Sem header → 401; chave errada → 401; chave certa → passa, com `apiConsumer`; env vazia → 503 |
| `api/__tests__/v1.test.js` | Com `pbFetch` falso: validação de datas, referência por id e por nome, 404, nome ambíguo, ordem dos prompts, o status `rejected` excluído por padrão, contagem e `in_pool` do `usage`, ausência de `collectionId`/`owner` nos itens |
| Build | `npm run build` passa, e `docker build` local sobe o container respondendo `/api/health` e `/api/v1/pages` (401 sem chave) |

## 7. Rollout

Cada passo externo **para e pede aprovação do Alex** antes.

1. Código, testes e docs em commits atômicos na `main` local.
2. **Staging PB** (`s85n1n1l759rw79ochoq813f`):
   - auditoria de regras (§5.4);
   - migration;
   - usuário `api-reader`;
   - smoke de só leitura.
3. **Staging app** (`nlcuerhphhsx5colix4qteam`):
   - envs `PF_API_KEYS`, `PB_API_READER_EMAIL` e `PB_API_READER_PASSWORD` (`PATCH`, nunca
     `POST` em envs);
   - **push em `main`**, que deploya o staging;
   - teste de todas as rotas com a chave de staging.
4. **Prod PB** (`liz97qc5hfu9gnvm12fk4qtd`): os mesmos passos do item 2. A migration só
   acrescenta e é compatível com o código atual, então pode ir antes do app.
5. **Prod app** (`marv90lu59ix8894wbjzqaqe`):
   - envs;
   - **deploy pela API** do Coolify do Contabo (nenhum push neste ciclo);
   - conferir 1 container e 200;
   - verificação **por conteúdo**: `GET /api/v1/prompts` para um dia conhecido, comparando com o
     export do app no mesmo dia.
6. Entregar as chaves: `yesbot` (para configurar no yesbot, num passo separado, no repo dele) e
   `agentes`.

**Rollback:**

- Apagar `PF_API_KEYS` e dar restart deixa a API desligada (503).
- O `down` da migration remove o papel `reader`. Antes, apagar o `api-reader`, porque o select
  não pode perder um valor que esteja em uso.

## 8. Riscos

- **Divergência entre export e API.** Mitigada pela fonte única em `src/shared` e pelo teste de
  paridade.
- **A extração do pool mudar o motor em silêncio.** Mitigada por testes de pool e pelos testes
  existentes. A extração não muda ordem nem regra.
- **Chave vazada.** Dá só leitura, e só destes dados. Revogação em minutos.
- **O PB do leitor fica restrito às regras.** Uma regra nova que restrinja leitura faz a API
  devolver menos sem erro. O smoke do §5.4 e a linha no ESTADO cobrem isso.
- **Prod atrás de `main`.** A prod é manual e já ficou dezenas de commits atrás. O deploy desta
  feature leva junto tudo que estiver em `main` naquele momento, e isso precisa ser conferido
  antes do passo 5.
