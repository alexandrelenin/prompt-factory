# prompt-factory-db — Especificação da migração para banco real

**Status:** Pronto para `/gsd:new-project` (nova sessão dentro deste diretório)
**Data:** 2026-05-24
**Autor da spec:** Alex + Claude (sessão anterior em `/home/alex/projects/yes`)

---

## 1. Contexto

### O que é o prompt-factory

App React+Vite + Express (`/home/alex/projects/prompt-factory/`) que gera prompts de vídeo Veo3 e legendas em espanhol para Reels de Instagram (audiência feminina 40+, persona "homem maduro silver fox"). Deployado em `prompt-factory.institutosintonia.com.br` via Coolify na druska, atrás de Cloudflare Access.

**Estado atual do código:**
- Front: React Router com páginas para Personas, Pages, Scenarios, Speeches, Outfits, Technical Specs, Generated Prompts, Production Queue, Production Calendar, Prompt Generator, Bulk Generator.
- Backend: `api/server.js` Express servindo o build estático + endpoints `/api/generate-speeches`, `/api/generate-captions`, `/api/health` (proxy OpenAI gpt-4o-mini).
- **Persistência: 100% localStorage do browser**, via `src/lib/storage.js` (prefixo `pf_`).
- Auth: nenhuma na aplicação. Cloudflare Access (gateway) é a única barreira hoje.

**Collections atuais em localStorage** (chaves `pf_*`):
- `pages` — páginas/contas Instagram
- `personas` — personas masculinas (silver fox etc.)
- `scenarios` — cenários visuais (Ranch, Beach, Pool, Mansion, Gourmet…) — 160 itens seedados
- `outfits` — vestuário
- `technical_specs` — specs técnicas de gravação
- `speeches` — frases em espanhol (geradas via OpenAI)
- `generated_prompts` — prompts finais que vão pro Veo3

### Por que migrar pra banco real

1. **Dados perdidos por device** — Alex em PC casa vs notebook vs celular não compartilha estado. (Demonstrado em 2026-05-24: o app do Weuker tinha `scenario_id` em todos os prompts; o do Alex não tinha — não era diferença de código, era diferença de dados em localStorage isolado por browser.)
2. **Sem backup** — limpar cache do browser apaga tudo.
3. **Sem multi-user** — Alex quer **contratar funcionário** que use o app pra operar pages dele. Funcionário precisa de login próprio, perfil próprio, e ver os dados dele (com permissões controladas).
4. **Sem sync entre devices** do mesmo usuário — mudou status num device, quer ver no outro em real time.
5. **Sem admin UI** — pra ver/editar dados crus hoje precisa abrir DevTools e mexer em localStorage.

### Escopo da operação

**Single-tenant operação Alex.** Alex + funcionários **dele**. Weuker é parceiro de ideias de código mas tem operação separada — **não compartilha dados** com Alex e **não é usuário** deste sistema. Multi-user aqui = Alex + funcionários da operação Alex, nunca cross-operação com Weuker.

---

## 2. Decisão técnica já tomada

**Stack escolhida: PocketBase.**

Avaliados 4 caminhos (PocketBase, Supabase, Postgres+Express custom, SQLite direto). PocketBase venceu pelos critérios:

| Requisito | PocketBase |
|---|---|
| Auth nativa (email/senha, OAuth) | ✅ pronta |
| Roles/permissões por collection | ✅ via API rules (mais simples que RLS) |
| Realtime sync entre devices | ✅ WebSocket nativo |
| Admin UI pronta | ✅ |
| Deploy | 1 binário + 1 volume no Coolify |
| Custo | R$0 |
| Lock-in | baixo (SQLite, export trivial) |

Trade-offs aceitos:
- SQLite (não é problema — DB inteiro provavelmente <100MB nos próximos anos).
- Comunidade menor que Supabase (compensado pela simplicidade).

**Por que NÃO Supabase:** trabalho extra de RLS + dependência externa não compensa pro caso single-tenant. (Reavaliar se abrir pra terceiros depois.)
**Por que NÃO Postgres custom:** reinventaria auth, roles e realtime — semanas vs uma tarde.
**Por que NÃO SQLite no Express atual:** sem auth/admin UI/realtime — só resolveria persistência.

---

## 3. Goal v1

Substituir totalmente o localStorage por PocketBase, mantendo o comportamento atual do app + adicionar:

1. **Tela de login** (email/senha) antes de qualquer página.
2. **Dois roles:** `admin` (Alex — full CRUD em tudo) e `funcionario` (CRUD restrito).
3. **Multi-device sync** — mudou no PC, aparece no notebook (realtime ou polling baixa freq, decidir).
4. **Migração one-shot** dos dados atuais em localStorage do Alex (script export → import).
5. **Admin UI do PocketBase** acessível pra Alex (criar funcionários, ver dados, editar manualmente).

---

## 4. Fora de escopo v1 (parking lot)

- ❌ OAuth (Google/GitHub login) — só email/senha por enquanto.
- ❌ 2FA.
- ❌ Auditoria / log de quem fez o quê (PocketBase loga; mas não tela própria pra Alex ver).
- ❌ Multi-tenancy (vários "Alex" no mesmo PocketBase, cada um vendo só seus dados). Single-tenant por design.
- ❌ Endpoint público / API pra terceiros consumirem.
- ❌ Refactor da geração OpenAI (continua no Express atual).
- ❌ Migrar app do Weuker (operação separada — ele continua localStorage no servidor dele).

---

## 5. Arquitetura proposta

### 5.1 Deploy do PocketBase

**Onde:** Druska, via Coolify. Container próprio com PocketBase binário.

**Subdomain proposto:** `pb-promptfactory.institutosintonia.com.br` (ou simplesmente `pb.institutosintonia.com.br` se for usar pra outros projetos depois). **Decisão pendente.**

**Cloudflare Access:** Decidir se o PocketBase fica também atrás de Access. Conflito potencial: PocketBase tem auth nativa; se Access estiver na frente, tem dois logins. **Decisão pendente** — possivelmente deixar admin UI atrás de Access (`/api/...` direto, `/_/...` (admin) gated).

**Volume persistente:** `/pb_data` montado em volume Coolify.

**Backup:** snapshot do `/pb_data` (SQLite + uploads) — cron rsync pra outro host ou pra `/home/alex/projects/yes/backups/` no laptop. **Definir frequência e destino.**

### 5.2 Schema das collections PocketBase

Espelham as collections atuais do localStorage, com `userId` FK pra owner.

#### `users` (built-in PocketBase, campos extras)
- `email` (built-in)
- `passwordHash` (built-in)
- `name` (text)
- `role` (select: `admin`, `funcionario`)
- `active` (bool, default true)

#### `pages`
Campos do localStorage atual (`page_name`, etc.) + `owner` (relation users).

#### `personas`
Campos atuais (`persona_name`, `persona_description`, etc.) + `owner` (relation users).

#### `scenarios`
Campos atuais (`id` legacy, `scenario_code`, `scenario_name`, `scenario_description`, `persona_id`, `environment_type`, `time_of_day`, `visual_mood`, `status`) + `owner`.

**Atenção:** Hoje há 160 scenarios seedados (sc-ranch-*, sc-car-*, sc-beach-*, sc-mansion-*, sc-gourmet-*, sc-pool-*, etc.). Decidir: seed compartilhado (sem owner) ou cada usuário tem seu próprio fork dos seeds?

#### `outfits`, `technical_specs`, `speeches`
Espelhar campos atuais. `owner` em todos.

#### `generated_prompts`
Campos atuais (`page_id`, `persona_id`, `scenario_id`, `outfit_id?`, `technical_spec_id?`, `final_prompt`, `production_date`, `status`, `created_at`) + `owner`.

`status` enum: `generated`, `video_ready`, `posted`.

### 5.3 Roles e permissões (API rules)

**admin:** CRUD em tudo (todos os registros, todos os usuários).

**funcionario:**
- `pages`, `personas`, `scenarios`, `outfits`, `technical_specs`, `speeches`: READ apenas (admin define o catálogo).
- `generated_prompts`: CRUD apenas onde `owner = @request.auth.id` (vê e edita só os dele).

**Decidir:** funcionário pode CRIAR `generated_prompts` (gerar prompts próprios) ou só pode operar (mudar status) em prompts criados pelo admin?

### 5.4 Refactor do frontend

**Estratégia:** Substituir `src/lib/storage.js` por wrapper sobre PocketBase SDK, mantendo a mesma API (`getCollection`, `addItem`, `updateItem`, `deleteItem`) pra minimizar mudança nas páginas.

```js
// src/lib/storage.js (novo)
import PocketBase from 'pocketbase'
const pb = new PocketBase(import.meta.env.VITE_PB_URL)

export async function getCollection(key) {
  return pb.collection(key).getFullList({ filter: `owner = "${pb.authStore.model.id}"` })
}
// etc.
```

**Telas que precisam mudar:** todas que chamam `getCollection`/`setCollection` precisam virar async + estados de loading. Lista (~15 arquivos em `src/pages/*` e `src/lib/*`).

**Auth flow novo:**
- Rota `/login` com form email/senha.
- Wrapper `RequireAuth` em todas as rotas existentes.
- Logout button no Layout.

### 5.5 Migration script (one-shot)

Página `/admin/migrate` (visível só pra Alex no início) que:
1. Lê `localStorage.getItem('pf_*')` do browser do Alex.
2. POSTa em batch pra cada collection PocketBase.
3. Marca migration_done flag.

Roda 1 vez no browser do Alex (onde estão os 10 prompts atuais + 160 scenarios + personas + pages). Depois desativa.

### 5.6 Realtime

PocketBase tem subscribe WebSocket. Mínimo viável: subscrever `generated_prompts` na Production Queue pra ver status mudar live. Resto pode ser fetch-on-mount.

---

## 6. Constraints / decisões pendentes

| # | Item | Opções | Decisão pendente |
|---|---|---|---|
| 1 | Subdomain do PocketBase | `pb-promptfactory.institutosintonia.com.br` vs `pb.institutosintonia.com.br` (genérico, reusar pra outros projetos) | Alex |
| 2 | Cloudflare Access na frente do PocketBase | Sim (admin UI gated) vs Não (só auth nativa PB) vs Híbrido (Access só em `/_/`) | Alex |
| 3 | Seeds de scenarios | Compartilhado (sem owner) vs por-usuário (fork) | Alex |
| 4 | Funcionário pode criar prompts | Sim (CRUD próprio) vs Não (só operar prompts do admin) | Alex |
| 5 | Backup do `pb_data` | rsync pra HOST, frequência | Alex + arquiteto |
| 6 | Migrar Cloudflare Access OFF do app? | Se o app passar a ter auth própria, Access vira redundância | Alex |
| 7 | Onde rodar Coolify deploy | Druska (junto do Express atual) — config OK | Decidido: druska |

---

## 7. Recursos e referências

### Repos / paths
- App: `/home/alex/projects/prompt-factory/`
- Repo remoto Alex: `git@github.com:alexandrelenin/prompt-factory.git`
- Repo remoto Weuker: `git@github.com:YesMonetize/prompt-factory.git` (NÃO mexer)
- Deploy Alex: druska, Coolify app `nlcuerhphhsx5colix4qteam`
- URL atual: `https://prompt-factory.institutosintonia.com.br/prompt-factory/`

### Acessos
- Druska SSH: `ssh druska` (alias)
- Coolify API token: `~/.secrets/coolify-druska.token`
- Coolify URL: `https://coolify.institutosintonia.com.br`

### Documentação PocketBase
- Site: https://pocketbase.io
- Docs: https://pocketbase.io/docs/
- JS SDK: https://github.com/pocketbase/js-sdk
- Docker deploy: https://pocketbase.io/docs/going-to-production/

### Arquivos-chave a estudar antes de planejar
- `prompt-factory/src/lib/storage.js` — camada de dados atual (54 linhas)
- `prompt-factory/src/pages/ProductionQueue.jsx` — mais complexa, bom estudo de caso pro refactor
- `prompt-factory/src/lib/seedData.js` e `expandData.js` — onde estão os 160 scenarios seedados
- `prompt-factory/api/server.js` — entender se vamos manter ou unificar

---

## 8. Próximos passos

1. **Nova sessão Claude dentro deste diretório** (`cd /home/alex/projects/prompt-factory-db`).
2. Rodar `/gsd:new-project` referenciando este SPEC: `/gsd:new-project @SPEC.md`.
3. GSD vai gerar PROJECT.md, REQUIREMENTS.md, ROADMAP.md em `.planning/` daqui.
4. Fases sugeridas (a roadmapper pode ajustar):
   - **Fase 1:** Subir PocketBase no Coolify + schema das collections + criar usuário admin
   - **Fase 2:** Auth no frontend (login, RequireAuth wrapper, logout)
   - **Fase 3:** Migrar camada de dados (storage.js → PB SDK) sem mudar UX
   - **Fase 4:** Migration script + import dos dados atuais
   - **Fase 5:** Roles (funcionário) + API rules
   - **Fase 6:** Realtime na Production Queue
   - **Fase 7:** Backup automatizado + ops finais

---

## 9. Notas de memória (do Alex)

Preferências do Alex relevantes pra execução:
- **Operações pequenas** (commits atômicos, ações pontuais — não bundles grandes).
- **Sem cerimônia desnecessária** (fixes pontuais: edita, commit, deploy — sem inventar PR review pra coisa pequena).
- **Validar antes de envio externo** (antes de ativar qualquer auth público, mostrar pra Alex aprovar).
- **Resilência a context resets** (por isso GSD com `.planning/` persistente).
- **Não escrever em servidores externos sem autorização** (mesmo Coolify — perguntar antes de criar app, mudar config).
