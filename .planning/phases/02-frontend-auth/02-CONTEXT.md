# Phase 2: Frontend Auth (Login, RequireAuth, Logout, pb.js Singleton) - Context

**Gathered:** 2026-05-26
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous) — all areas accepted at defaults

<domain>
## Phase Boundary

Block every route of the React+Vite app behind a login form that authenticates against `https://pb.institutosintonia.com.br` via the PocketBase JS SDK. Session must persist across browser refreshes and tabs, expired tokens must redirect cleanly without crashes, and the `pb` client must be a singleton (no per-component `new PocketBase()`). Express side adds a CSP header.

Out of scope: OAuth, 2FA, password reset self-service, role-based UI gating (phase 5), realtime (phase 6).

The phase touches the **sibling repo** `/home/alex/projects/prompt-factory/` (the React+Vite+Express app). Planning artifacts stay here in `prompt-factory-db/.planning/`; code commits go to the prompt-factory repo.

</domain>

<decisions>
## Implementation Decisions

### Area 1: Login Page UX
- Visual: card centralizado em dark theme (mesmo `bg-dark-800/600` do Layout), ícone `Factory` do lucide-react + título "Prompt Factory" + subtítulo "Veo3 Production". Card largura `max-w-sm` ou `max-w-md`.
- Erro de auth (senha errada / email inexistente): texto inline em vermelho `text-red-400` abaixo dos campos com mensagem genérica "Email ou senha inválidos" (não revela qual dos dois falhou — boa prática anti-enumeration).
- Loading state no submit: botão fica disabled, label muda pra "Entrando…" + spinner pequeno (loader2 do lucide com `animate-spin`).
- "Esqueci a senha" link: NÃO mostra. AUTH-V2-03 está deferido pra v2; em v1 o admin reseta via PB admin UI conforme README §"Superuser Recovery" (mesma cerimônia para usuários comuns: `docker exec ... /app/pocketbase users update <email> <new-pw>` ou via `/_/`).

### Area 2: Routing & RequireAuth
- Implementação: componente wrapper `<RequireAuth>` em `src/components/RequireAuth.jsx`. Envolve `<Layout/>` em `App.jsx`. **Não migra pra `createBrowserRouter` / loaders** — a app está em React Router v6 modo Routes + StrictMode + `BrowserRouter basename="/prompt-factory"`, refator de modo data-router seria escopo extra e não traz ganho aqui.
- `/login` montado como rota top-level **fora** do `<Layout/>` para não mostrar a sidebar na tela de login.
- Loading state inicial: `<RequireAuth>` lê `pb.authStore.isValid` (síncrono, lê de `localStorage`) — sem flash perceptível na maioria dos casos. Se for preciso aguardar refresh, mostra full-screen `<div>` simples com spinner. Não usar `<Suspense>` (overhead que não justifica).
- Redirect pós-login: hook `useNavigate()` lê `location.state?.from` ou `searchParams.get('next')`, redireciona pra essa rota; fallback `/` (Dashboard).

### Area 3: 401 / Expiry handling
- Interceptor: `pb.beforeSend` é setado uma única vez no módulo `src/lib/pb.js` (singleton). Captura erros 401 → chama `pb.authStore.clear()` → `window.location.href = '/prompt-factory/login?next=' + encodeURIComponent(window.location.pathname)`. **Não tenta refresh em cima de 401** (esse cenário = token já inválido, refresh também falharia).
- Refresh proativo: `<RequireAuth>` registra um `useEffect` que chama `pb.collection('users').authRefresh()` a cada 30min via `setInterval`. Em caso de erro, deixa o próximo 401 fazer o redirect. Mata o interval no cleanup.
- Token TTL: deixa PB defaults — `users` token TTL é 7 dias (`accessTokenTTL`). AUTH-05 menciona "admin TTL ≤1h" mas isso é só relevante pra `_superusers`, que tem seu próprio TTL gerenciado via Settings na admin UI. Usuário comum com TTL de 7 dias + refresh-em-30min + redirect-em-401 atende todos os cenários práticos.
- Já autenticado visitando `/login`: redirect imediato pra `/` (ou `?next=`). Implementado como `useEffect` no componente Login que checa `pb.authStore.isValid`.

### Area 4: CSP + Logout button
- CSP: `helmet` (`npm i helmet`) no `api/server.js` antes dos handlers OpenAI.
- Policy: `default-src 'self'`; `connect-src 'self' https://pb.institutosintonia.com.br`; `script-src 'self'`; `style-src 'self' 'unsafe-inline'` (Tailwind injeta inline); `img-src 'self' data:`; `font-src 'self' data:`; `frame-ancestors 'none'`.
- CSP só em production: `if (process.env.NODE_ENV === 'production') app.use(helmet({ contentSecurityPolicy: { directives: {...} } }))`. Em dev, Vite HMR exige `unsafe-eval` e o servidor dev roda em outro processo de qualquer jeito.
- Logout: novo botão no Layout, **footer da sidebar** (abaixo do nav scroll). Mostra email do usuário (`pb.authStore.record?.email`) em texto pequeno + ícone `LogOut` (lucide) + label "Sair". Click → `pb.authStore.clear()` → `navigate('/login')`. Sem dialog de confirmação (operação reversível em 5s).

### Claude's Discretion
- Cor exata e spacing do card de login (Tailwind classes — vou seguir o padrão dark-800/600 já usado).
- Estrutura interna dos novos arquivos (`src/lib/pb.js`, `src/components/RequireAuth.jsx`, `src/pages/Login.jsx`).
- Posição vertical exata do footer da sidebar (vou pegar inspiração do layout atual).
- Nome exato do prop ou variant — deixa como Claude julgar idiomático com o restante do código.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/Layout.jsx` (existing) — sidebar + outlet pattern. Logout entra como adição no footer dessa sidebar.
- `lucide-react` icons — `Factory` (logo do app), `LogOut`, `Loader2` (spinner), `LogIn` (botão).
- Tailwind theme tokens: `bg-dark-800`, `bg-dark-600`, `text-brand-primary`, `text-gray-400/500`.
- React Router v6 (`Routes`, `Route`, `Outlet`, `NavLink`, `useNavigate`, `useLocation`, `useSearchParams`).
- `src/main.jsx` envolve em `<BrowserRouter basename="/prompt-factory">` — todos os paths já são relativos a `/prompt-factory`.
- `src/lib/storage.js` — API pública atual (`getCollection`, `addItem`, `updateItem`, `deleteItem`, `getById`, `generateId`, `isSeeded`, `markSeeded`). NÃO mexer aqui na phase 02 — phase 03 reescreve.
- `api/server.js` — Express. `app.use(cors())` + `app.use(express.json())`. Sem helmet ainda. Sirve build estático (build do Vite em `/dist`) + endpoints OpenAI.

### Established Patterns
- React functional components com hooks; sem class components.
- Tailwind utility-first, dark theme, sem CSS-in-JS.
- `useState` + `useEffect` direto, sem Redux/Zustand.
- `useNavigate()`/`useLocation()` para nav imperativa.
- StrictMode habilitado (`src/main.jsx`).
- Vite plugin react (Fast Refresh). Dev server: `npm run dev`.

### Integration Points
- `App.jsx` — adicionar `<Route path="/login" element={<Login/>} />` no top level e envolver o grupo `<Route element={<Layout/>}>` em `<Route element={<RequireAuth/>}>`.
- `src/lib/` — novo `pb.js` (singleton + beforeSend hook).
- `src/components/Layout.jsx` — adicionar footer com botão de logout + email do usuário.
- `api/server.js` — adicionar `import helmet from 'helmet'` + middleware no topo (antes dos handlers).
- `package.json` (frontend) — adicionar `pocketbase` ao deps.
- `api/package.json` (backend) — adicionar `helmet` ao deps.
- Env var nova: `VITE_PB_URL` (default `https://pb.institutosintonia.com.br`); definida em `.env`/`.env.production` na raiz do frontend repo.

</code_context>

<specifics>
## Specific Ideas

- Nome do hook setado em `pb.js`: simples `beforeSend` (PocketBase SDK convention).
- Para `redirect-after-login`, preferir `useLocation().state?.from` (mais idiomático em React Router v6) sobre query string `?next=`. Mas o ROADMAP criterion #1 cita `?next=<route>` explicitamente, então **implementar ambos** — RequireAuth passa via `state.from` e fallback `?next=`; Login lê os dois (state primeiro, query depois).
- Mensagem do erro de login: "Email ou senha inválidos" (em português, mesmo padrão do app atual que tem strings em português + espanhol). Nunca revelar qual dos dois é o problema.

</specifics>

<deferred>
## Deferred Ideas

- OAuth (Google) — AUTH-V2-01.
- 2FA TOTP para usuários comuns — AUTH-V2-02. (Superuser já decidiu sem MFA em D-10.)
- Self-service password reset — AUTH-V2-03.
- UI de gestão de usuários dentro do app (criar funcionário sem ir no /_/) — pode entrar no phase 5 ou v2.
- Role-based hiding de itens da sidebar (funcionário não vê algo) — phase 5.
- "Remember me" / token persistence variants — LocalAuthStore já default = persistente entre sessões; nada a fazer aqui.
- Captcha / rate limit no /login — phase 5 hardening junto com API rules.

</deferred>
