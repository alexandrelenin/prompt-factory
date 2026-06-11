# Login/Auth — Dossiê

## O que faz (linguagem de usuário)

- Exibe uma tela de login minimalista (email + senha) antes de qualquer rota protegida.
- Redireciona automaticamente para a página de destino após login bem-sucedido; preserva a URL original quando o usuário chega via deep-link ou timeout de sessão.
- Mantém a sessão ativa com renovação silenciosa do token a cada 30 minutos em background.
- Detecta logout ou expiração em outras abas e redireciona para `/login` sem recarregar a página.
- Intercepta qualquer resposta HTTP 401 e redireciona para `/login?next=<caminho-atual>` globalmente.
- Filtra o menu de navegação conforme o papel do usuário (`admin` vê todos os itens; `funcionario` vê apenas Dashboard, Generators, History, Queue e Calendar).

## Como faz (fluxo de dados)

**Singleton PB** — `src/lib/pb.js:1-36`  
`new PocketBase(VITE_PB_URL)` criado uma única vez; `pb.autoCancellation(false)` evita cancelamentos implícitos em chamadas paralelas. Hook `pb.afterSend` (linha 23) monitora 401 globalmente e limpa `authStore` + força `window.location.assign`.

**Login.jsx** — `src/pages/Login.jsx:29-47`  
`pb.collection('users').authWithPassword(email, password)` da coleção nativa `users` do PocketBase. Em caso de erro 400, mostra "Email ou senha inválidos" (anti-enumeração: PB retorna 400 para ambos os casos). Qualquer outro status recebe mensagem de conectividade genérica. Após sucesso, `navigate(next, { replace: true })`.

**RequireAuth.jsx** — `src/components/RequireAuth.jsx:8-35`  
Guard de rota que lê `pb.authStore.isValid` no estado local. Dois efeitos: (1) `pb.authStore.onChange` mantém o estado sincronizado com outras abas (via `BroadcastChannel` nativo do SDK); (2) `setInterval` a cada 30 min chama `pb.collection('users').authRefresh()` — falhas swallowed, sem redirect reativo. Se não autenticado, `<Navigate to="/login" state={{ from: location }} />`.

**Layout.jsx** — `src/components/Layout.jsx:30-32,34-37`  
Lê `pb.authStore.record?.role` para filtrar `navItems` com `adminOnly: true`. Logout chama `pb.authStore.clear()` + `navigate('/login')` (linha 35-37); isso dispara `onChange` no `RequireAuth` de outras abas abertas.

**Coleção PB:** `users` (nativa). Campo customizado: `role` (`select`, valores `admin` | `funcionario`).

## Incompleto ou problemático

| # | Achado | Arquivo:Linha | Severidade |
|---|--------|--------------|------------|
| 1 | **authRefresh silencia falhas** — se o token expirar e a renovação falhar, `RequireAuth` não reage; o usuário só é expulso na próxima chamada que retorna 401 via `afterSend`. Numa sessão em que o usuário não clica nada (ex.: fica com a aba aberta no Dashboard), pode continuar "vendo" a UI por até 30 min sem sessão válida. | `RequireAuth.jsx:26-28` | Média |
| 2 | **`afterSend` usa `window.location.assign`** (hard reload) em vez de `navigate()` do React Router. Isso destrói qualquer estado React não persistido (formulários preenchidos, geração em andamento). A consequência é perda de trabalho não salvo quando o token expira durante edição. | `pb.js:29` | Média |
| 3 | **Role lida de `authStore.record` sem reatividade** — `Layout.jsx` lê `userRole` uma vez no render; se o role mudar no PB (ex.: admin rebaixa funcionário) sem reload, a sidebar mostra itens incorretos. Não há subscription no `users` record para refletir mudança de role. | `Layout.jsx:31-32` | Baixa (operação single-user/poucas contas) |
| 4 | **Sem feedback de "campo obrigatório"** — o `required` no HTML previne submit vazio, mas não há mensagem de erro visual customizada; o browser nativo exibe tooltip inconsistente com o design. | `Login.jsx:66,82` | Baixa |
| 5 | **`VITE_PB_URL` sem fallback de aviso** — se a variável não for setada em prod, o fallback hardcoded `https://pb.institutosintonia.com.br` é silencioso; não há `console.warn` para facilitar debug em ambientes novos. | `pb.js:3` | Baixa |
| 6 | **Logout não aguarda invalidação server-side** — `pb.authStore.clear()` limpa apenas o lado cliente; não chama endpoint de revogação de token no PB. PocketBase não tem revogação por padrão (tokens JWT stateless), então isso é comportamento correto da plataforma, mas vale documentar. | `Layout.jsx:35` | Informativo |

## Sugestões de melhoria (priorizadas)

| Pri | Sugestão | Esforço |
|-----|----------|---------|
| 1 | **authRefresh reativo**: no callback de erro do `setInterval`, se o status for 401 ou `pb.authStore.isValid === false`, chamar `setAuthValid(false)` para disparar redirect imediato em vez de esperar a próxima chamada. | S |
| 2 | **Substituir `window.location.assign` por navegação React**: no `afterSend`, emitir um evento customizado (`pb-unauthorized`) e capturar em `RequireAuth` com `useEffect` para chamar `navigate('/login', ...)`. Preserva estado React e usa o router corretamente. | M |
| 3 | **Rolar role por onChange**: `pb.authStore.onChange` já é monitorado; adicionar `setUserRole(pb.authStore.record?.role)` junto ao `setAuthValid`, ou usar `useState(() => pb.authStore.record?.role)` em `Layout` com listener, para refletir mudanças sem reload. | S |
| 4 | **Mensagens de erro customizadas para campos vazios**: substituir validação HTML nativa por checagem explícita no `handleSubmit` com `setError(...)` antes do request. | S |
| 5 | **Indicador de role na UI**: mostrar `[Admin]` / `[Funcionário]` discretamente junto ao email no footer da sidebar, tornando o contexto de permissão visível. | S |

## Ganchos com a v3

- **Meta 5 — competitor_refs ao vivo na geração**: a geração de prompts fará mais chamadas PB em paralelo (competitor_refs + cenários + falas). O `pb.autoCancellation(false)` já está correto para isso. Nenhuma mudança na camada de auth, mas o `afterSend` 401 pode interromper mid-generation — o item de melhoria #2 (navegar via React em vez de hard reload) evita perda do lote em andamento.
- **Meta 2 — tracking de uso de falas** e **Meta 4 — CTA interativo**: se essas features exigirem escrita de dados pelo `funcionario`, as API rules do PB precisam permitir `create/update` na coleção de tracking para o role `funcionario`. O fluxo de auth em si não muda, mas o role lido em `authStore.record` será usado para decidir quais ações expor na UI.
- **Meta 7 — fix realtime browser**: o `RequireAuth` já limpa a subscription `authStore.onChange` no unmount (linha 16). O bug de realtime reportado não está na camada de auth, mas qualquer reconnect de WebSocket PB após 401 precisa que o `authStore` ainda seja válido — melhoria #1 evita a janela de inconsistência.
- **Meta 1 — copiar próximos 5 prompts (Production Queue)**: não afeta auth diretamente; funcionários precisam de acesso à rota `/queue`, que não tem `adminOnly`, portanto já está disponível.

## Perguntas para o Alex

1. **Funcionários usam a tela de login pelo celular?** A sidebar mobile existe, mas não há teste documentado em viewport < 640px — vale definir se o layout de login precisa de ajuste.
2. **Há intenção de adicionar "esqueci minha senha"?** PocketBase tem fluxo de reset por email nativo; hoje não há link visível nem configuração de SMTP no deploy.
3. **A renovação de token a cada 30 min é suficiente?** O token PB tem validade padrão de 7 dias; o intervalo de 30 min é muito mais frequente que o necessário — foi uma decisão consciente ou pode ser estendido (ex.: 6h)?
4. **Funcionários devem poder trocar a própria senha dentro do app?** Hoje não há nenhuma página de perfil/senha; somente o superuser via admin UI consegue resetar.
5. **Há plano de adicionar MFA para o Alex?** PocketBase v0.38 suporta MFA na coleção `_superusers`; para `users` comuns ainda não há suporte nativo — relevante se a conta do Alex como `users` (não superuser) for comprometida.
