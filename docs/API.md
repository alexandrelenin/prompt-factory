# API de leitura do prompt-factory

Para os agentes do Alex lerem dados do PF em JSON. Só leitura.

1. **Gere uma chave** no app, em **Chaves de API** (menu de admin). Copie na hora: ela não aparece de novo.
2. **Chame** com `Authorization: Bearer <chave>` e um `User-Agent` próprio. O Cloudflare bloqueia o padrão de bibliotecas, como `Python-urllib`.
3. **Comece pela descoberta**, que lista as rotas e as páginas existentes:

```bash
curl -s -A meu-agente/1.0 -H "Authorization: Bearer $CHAVE" https://prompt-factory.readclarito.com/api/v1
```

| Rota | O que devolve |
|---|---|
| `GET /api/v1` | rotas + páginas existentes |
| `GET /api/v1/pages` | páginas com persona resumida (`?status=active`) |
| `GET /api/v1/pages/{id ou nome}` | página + persona + `pool` + `usage` (`?from=&to=`) |
| `GET /api/v1/prompts?from=YYYY-MM-DD&to=YYYY-MM-DD[&page=][&status=]` | prompts de vídeo |
| `GET /api/v1/personas`, `scenarios`, `outfits`, `speeches`, `technical-specs` | listas (`?status=`, `?archetype=` (vazio = genéricos), `?language=` só em falas, `page`, `perPage` até 500) |

**Prompts.**

- Cada item traz os 7 campos do botão "JSON-legenda" da Fila, gerados pelo mesmo código: `code, page, title, caption, datetime, type, ai`.
- Traz também `status`, `production_date`, `post_slot`, os blocos do prompt (`persona, cenario, wardrobe, speech, technical, negative`) e os ids em `refs`.
- `code` = `c_<id>`, a chave que amarra legenda, vídeo e post.
- Por padrão exclui `rejected`.

**Bundle da página.**

- `pool` é o que o motor **pode** usar na página. É limite superior: na geração, o motor ainda filtra por emoção e slot.
  - cenários e roupas: os do arquétipo da persona; se não houver nenhum, os genéricos. O campo `match` diz qual dos dois;
  - falas: as do idioma da página;
  - `companion_speeches`: as de acompanhante;
  - specs: as ativas.
- `usage` é o que de fato foi usado, com `count`.
  - `in_pool: false` = o item foi usado mas saiu do pool;
  - `code: null` = o registro foi apagado.

**Erros:** `{"error":{"code","message"}}`.

- `400 bad_request`;
- `401 unauthorized` (chave inválida ou revogada);
- `404 page_not_found` / `not_found`;
- `502 upstream_error` (banco indisponível; tente de novo).

**Revogar:** apague a chave na tela. Ela para de funcionar em até 1 minuto.
