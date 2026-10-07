# 011 — API de leitura para os agentes do Alex (v2, enxuta)

**Status:** spec reescrita em 2026-10-07 a pedido do Alex. A v1 desta spec (chaves em
`~/.secrets`, hash em env, papel `reader`, auditoria, golden do motor) foi **descartada por
excesso**: o PF é ferramenta pessoal, não SaaS. A v1 continua no histórico do git (`7568a53`).

## Objetivo

Os agentes do Alex leem dados do PF em JSON sem entrar no banco. A chave é gerada **no próprio
PF**, numa tela, e o Alex a copia e entrega a quem vai usar.

## Como funciona

1. **Tela "Chaves de API"** (só admin, no menu):
   - nome + botão "Gerar";
   - a chave aparece uma vez, com botão de copiar;
   - lista com nome, início da chave, data de criação, último uso e botão "Revogar" (apaga).
2. **Coleção `api_keys` no PocketBase**, só admin: `name`, `key_hash` (sha256), `key_prefix`
   (os 8 primeiros caracteres, para reconhecer a chave) e `last_used_at`. A chave inteira nunca é
   gravada.
   - A chave é gerada no browser (`crypto.getRandomValues`), o hash também (`crypto.subtle`), e só
     o hash vai para o banco.
3. **API** em `https://prompt-factory.readclarito.com/api/v1/`. Tudo `GET`, tudo JSON, com
   `Authorization: Bearer <chave>`.
   - O servidor confere o hash contra `api_keys`, com um cache de 60 s.
   - Uma chave revogada para de funcionar em até 60 s.
   - Uma chave recém-gerada funciona na hora: num hash desconhecido, o servidor recarrega o cache.
4. **O servidor lê o banco com um usuário de serviço** (`role=admin`, ativo), com as envs
   `PB_API_EMAIL` e `PB_API_PASSWORD`.
   - Não dá para reaproveitar o usuário do revisor IA: em 2026-10-07, o `PB_REVIEWER_EMAIL` da
     prod aponta para um e-mail que não existe no PB de prod.

## Rotas

| Rota | O que devolve |
|---|---|
| `GET /api/v1` | **Descoberta**: lista de rotas com descrição + as páginas existentes (`id`, `page_name`, `status`, `language`, persona resumida). É a primeira chamada de um agente |
| `GET /api/v1/pages` | Páginas com a persona resumida (`?status=active` opcional) |
| `GET /api/v1/pages/<id ou nome>` | Página + persona + `pool` (cenários, roupas, falas, falas de acompanhante e specs que o motor pode usar nela) + `usage` (o que de fato foi usado, com contagem; `?from=&to=` opcional) |
| `GET /api/v1/prompts?from=&to=[&page=][&status=]` | Prompts de vídeo da faixa de datas. Cada item = os 7 campos do JSON-legenda do app (`code, page, title, caption, datetime, type, ai`) + `status`, `production_date`, `post_slot`, blocos (`persona, cenario, wardrobe, speech, technical, negative`) e `refs` (ids). Por padrão exclui `rejected` |
| `GET /api/v1/personas`, `scenarios`, `outfits`, `speeches`, `technical-specs` | Listas com `?status=`, `?archetype=` (vazio = genéricos), `?language=` (só falas), `page` e `perPage` (até 500) |

- Os itens não trazem `collectionId`, `collectionName`, `owner` nem `expand`.
- Erro: `{"error":{"code","message"}}`.
  - `400 bad_request`: parâmetro inválido, data impossível ou `from > to`.
  - `401 unauthorized`.
  - `404 page_not_found` / `not_found`.
  - `502 upstream_error`: o PB falhou.

**Pool** = a mesma regra do motor (`generateSlotPrompt`):

- cenários e roupas: os ativos do arquétipo da persona; se não houver nenhum, os genéricos;
- falas: ativas, no idioma da página, sem acompanhante; as do arquétipo mais as genéricas;
- acompanhante: à parte;
- specs: as ativas.

O motor **não é tocado**. A regra é copiada para a API com um comentário apontando a origem. É
limite superior: na geração o motor ainda filtra por emoção, slot etc.

## Uma única coisa compartilhada com o front

As funções do JSON-legenda (`sceneCode`, `getCaption`, `titleHook`, `formatDatetimeIso`…) saem de
`ProductionQueue.jsx` para `src/shared/manifest.js`, junto com o que elas usam
(`parsePromptBlocks`, `buildPersonaField`, `personaAppearance` e `pbDateOnly`). O botão do app e a
API passam a usar o mesmo código, então o yesbot nunca recebe duas versões da legenda. O
Dockerfile copia `src/shared` para o container.

## Fora

Imagens, escrita, MCP, papel `reader`, rate limit, telas além da de chaves.

## Rollout (cada passo externo com OK do Alex)

1. A migration da coleção `api_keys` nos dois PBs.
2. O usuário de serviço nos dois PBs.
3. As envs `PB_API_EMAIL`/`PB_API_PASSWORD` no staging e na prod.
4. Push (deploya o staging) e teste.
5. Deploy da prod pela API.
6. Gerar a primeira chave pela tela e testar com `curl`.
