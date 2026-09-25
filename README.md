# prompt-factory

Gerador de prompts para o pipeline AdSense / Reels — copy curto em ES para hombre maduro (silver fox), público feminino 40+.

**Stack:** React 18 + Vite 6 + Tailwind 3 (frontend) · Node 20 + Express + OpenAI SDK (API).

---

## Quem é esse repo

Este é o **repo do Alex** (`alexandrelenin/prompt-factory`) — minha área de
trabalho pessoal. É um dos lados de um setup dual:

| Repo | Dono | Deploy |
|------|------|--------|
| `alexandrelenin/prompt-factory` | Alex (este) | Contabo via Coolify → `prompt-factory.readclarito.com/prompt-factory/` (prod); druska → `staging-prompt-factory.readclarito.com` (staging) |
| `YesMonetize/prompt-factory` | Weuker (conta compartilhada YesMonetize) | Servidor dele `207.180.234.253` → `yesbooster.app/prompt-factory/` |

**Os dois repos NÃO se sincronizam automaticamente.** Quando você quiser ver
o que o Weuker mudou, dá um `git diff` com a `main` dele (instruções abaixo).
Quando achar útil, traz manual (cherry-pick ou copia o arquivo).

---

## Setup local

Você desenvolve em qualquer máquina sua. Setup uma vez:

```bash
git clone git@github.com:alexandrelenin/prompt-factory.git
cd prompt-factory
npm install
cp api/env.example api/.env     # editar OPENAI_API_KEY
```

Roda local:

```bash
# Terminal 1 — frontend (Vite dev server na :5173)
npm run dev

# Terminal 2 — API (Express na :3050)
cd api && node server.js
```

---

## Deploy

Fonte de verdade: **`CLAUDE.md`** (seção Deploy) e **`docs/ESTADO.md`** §6.

| Ambiente | Onde | Domínio | Como deploya |
|---|---|---|---|
| **Produção** | Contabo (Coolify, app `marv90lu59ix8894wbjzqaqe`) | `https://prompt-factory.readclarito.com/prompt-factory/` · PB `https://prompt-factory-pb.readclarito.com` | **Manual**, pela API ou UI do Coolify do Contabo. Sobe o `main` HEAD do momento. |
| **Staging** | druska (Coolify, app `nlcuerhphhsx5colix4qteam`) | `https://staging-prompt-factory.readclarito.com/` · PB `https://staging-prompt-factory-pb.readclarito.com` | Push em `main` (GitHub App). |

```bash
# deploy de prod (só com aprovação do Alex)
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
  "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
```

- **Push OU API, nunca os dois no mesmo ciclo**: os dois juntos geram 2 deploys concorrentes e derrubam o app.
- Tag `v*` não é o fluxo de prod, mas `.github/workflows/release.yml` ainda chama a API da prod em push de tag. Não empurre tag sem conferir.
- Os domínios `*.institutosintonia.com.br` do app e do PB estão mortos (503) desde a troca para `readclarito.com` (2026-06).
- Direção nova (2026-09-25): trabalhar direto em prod, com push em `main` deployando a prod. **Ainda não implementado**: ver TODO-DEPLOY-01 no `CLAUDE.md`.

---

## Comparar/importar mudanças do Weuker

O Weuker desenvolve no servidor dele e dá push pra `YesMonetize/prompt-factory main`.

```bash
# adicionar o repo dele como remote secundário (só leitura)
git remote add weuker git@github.com:YesMonetize/prompt-factory.git
git fetch weuker

# ver o que mudou
git log weuker/main --oneline
git diff main..weuker/main

# trazer um arquivo específico
git checkout weuker/main -- src/pages/PromptGenerator.jsx

# ou cherry-pick um commit inteiro
git cherry-pick <sha-do-commit>
```

---

## Compartilhar mudanças com o Weuker

Não há automação. Quando uma mudança sua valer pra ele:

1. Avisa por mensagem (WhatsApp/Telegram) qual commit ou branch olhar
2. Ele decide se quer trazer pro lado dele
3. Ele puxa manualmente do `alexandrelenin/prompt-factory` se interessar

---

## Estrutura do projeto

```
prompt-factory/
├── src/                 ← React (Vite)
│   ├── App.jsx
│   ├── main.jsx
│   ├── components/
│   ├── lib/
│   │   ├── promptEngine.js
│   │   ├── seedData.js
│   │   ├── expandData.js
│   │   ├── exportUtils.js
│   │   └── storage.js
│   └── pages/           ← 11 telas (Dashboard, PromptGenerator, BulkGenerator, …)
├── api/                 ← Express + OpenAI
│   ├── server.js
│   └── package.json
├── public/              ← assets estáticos
├── index.html           ← entry Vite
├── vite.config.js
├── tailwind.config.js
└── package.json
```

---

## Servidor do Weuker (referência, não mexer)

- Host: `207.180.234.253` (acesso ssh `root` no cofre)
- Path: `/www/wwwroot/yesbooster.app/prompt-factory/`
- Workflow dele: edita direto no FS → `npm run build` local → `git push` pra `YesMonetize/prompt-factory main`
- Deploy key dedicada em `/root/.ssh/id_ed25519_yesmonetize_prompt-factory` (autoriza só esse repo)
- SSH config alias: `git@github-pf:YesMonetize/prompt-factory.git`

---

## Backups

- **Última cópia integral do servidor** (pré git-init): `_backups/yesbooster-server/apps/yesbooster.app/prompt-factory/` (build only) + tar source completo em `yes/backups/yesbooster_prompt-factory_source_20260522.tar.gz`
- **Estado pré git-init no servidor**: `yes/backups/prompt-factory_pre-gitinit_20260523.tar.gz` (21 MB, com node_modules)

---

*Setup atual estabelecido em 2026-05-23. Documento referenciado em `yes/_fonte/CODIGO.md` para contexto operacional.*
