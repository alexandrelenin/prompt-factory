# 011 — Tela de gestão de usuários

_Design aprovado por Alex em 2026-08-07. Metodologia: superpowers (brainstorming → spec → plano)._

## Problema

Hoje o app não tem nenhuma tela de usuários. Não dá para trocar a própria senha nem
cadastrar alguém sem abrir o admin do PocketBase com credencial de superuser. As rotas
em `src/App.jsx` param em `/login` e nas telas de produção.

Isso apareceu na prática quando o Alex precisou (a) trocar a própria senha e (b) dar
acesso a um parceiro. Ambas as operações exigiram acesso ao superuser — que é a
credencial de emergência, não a de trabalho.

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| D-1 | Escopo | Gestão de usuários (admin) **+** troca da própria senha (todos) |
| D-2 | Reset de senha de terceiro pelo admin | **Fora.** Exigiria rota nova no Express autenticando como superuser |
| D-3 | Papel `funcionario` | Mantido no seletor, **com aviso** de que a conta começa vazia |
| D-4 | Remoção de usuário | **Só desativar.** Apagar continua sendo caso raro, no admin do PocketBase |
| D-5 | Estrutura | Duas rotas separadas — `/usuarios` (admin) e `/minha-conta` (todos) |

D-5 foi escolhida sobre uma página com abas e sobre um modal na sidebar: é a única em que
cada peça responde sozinha "o que eu faço e quem me usa", e ambas copiam padrões já
presentes no repo. O ponto forte do modal (descoberta) foi incorporado transformando o
email do rodapé da sidebar em link para `/minha-conta`.

## Capacidades reais do PocketBase (verificado)

Medido em **staging** (`https://staging-prompt-factory-pb.readclarito.com`) em 2026-08-07,
autenticando como um usuário `role=admin` da coleção `users` — **não** como superuser.
Nada foi executado contra produção. As regras da coleção `users` foram conferidas nos dois
ambientes e são idênticas às de `deploy/roles/rules.js:78-84`.

| Operação | Admin do app | Funcionário |
|---|---|---|
| Listar usuários | ⚠️ ✅ mas **sem o campo `email`** — ver abaixo | ⬜ devolve 0 registros |
| Ver a si mesmo | ✅ | ✅ |
| Criar usuário (com senha) | ✅ | ❌ |
| Trocar `name` de outro | ✅ | ❌ |
| Trocar `email` de outro | ❌ 400 `validation_values_mismatch` | ❌ |
| Trocar `role` / `active` de outro | ✅ | ❌ |
| Trocar o próprio `role` / `active` | ✅ (footgun, ver G-1) | ❌ 404 |
| Trocar o próprio `name` | ✅ | ✅ |
| Trocar a própria senha (com `oldPassword`) | ✅ | ✅ |
| Resetar a senha de outro | ❌ 400 `oldPassword: Cannot be blank` | ❌ |
| Apagar usuário | ✅ (não usaremos — D-4) | ❌ |

Validações do servidor confirmadas na criação: senha obrigatória, mínimo de 8 caracteres
(`validation_min_text_constraint`), email único (`validation_not_unique`).

### ⚠️ Correção desta tabela (2026-08-08) — "200" não é "veio o campo"

A linha "Listar usuários ✅" foi escrita a partir de uma sondagem que **contou os registros
sem olhar o conteúdo**. A revisão final descobriu que o payload vinha sem `email`: o
PocketBase omite o campo em registros de auth quando quem pede não é superuser, não tem
manage access (`users.manageRule` é `null`), e o registro tem `emailVisibility=false`.

Consequência real, se não tivesse sido pego: a coluna principal da `/usuarios` em branco,
o modal de edição sem email, e o confirm de desativar perguntando "Desativar ?" — para
todos os registros menos o de quem estava olhando. E auto-perpetuante, porque usuários
criados pela tela nasciam com `emailVisibility=false`.

Resolvido sem tocar em API rule: `emailVisibility: true` no payload de criação (o campo
não é manage-guarded, então admin do app pode setá-lo) + fallback de exibição
`email || name || id` + backfill dos registros existentes em staging e prod.

**Lição para as próximas sondagens deste documento:** registrar o *payload*, não o status.
Uma requisição que responde 200 pode estar devolvendo menos campos do que a tela precisa.
As demais linhas desta tabela foram escritas a partir de valores realmente impressos, mas
merecem o mesmo ceticismo antes de virarem decisão de design.

### Quatro armadilhas reproduzidas

1. **Auto-lockout.** Um admin consegue desativar a si mesmo. Depois disso toda regra
   falha e o app fica inútil para ele. O servidor não impede.
2. **Sessão fantasma após trocar a própria senha.** O servidor invalida o token
   (`authRefresh` → 401), mas o SDK não percebe: `authStore.isValid` continua `true` e as
   listagens passam a devolver **0 registros com status 200**. O interceptor de 401 em
   `src/lib/pb.js:28` nunca dispara, porque não há 401.
3. **Usuário inativo loga normalmente.** `authWithPassword` não olha o campo `active`.
   A pessoa entra e cai no mesmo app fantasma do item 2, sem mensagem alguma.
4. **Apagar usuário deixa dados órfãos.** As relações `owner` têm `cascadeDelete=false`,
   então os registros sobrevivem com `owner` vazio — invisíveis para todos, já que toda
   regra de leitura compara `owner` com o usuário autenticado. Foi o que aconteceu ao
   remover a conta `smoke@example.com` de produção em 2026-08-06. É a razão de D-4.

## Arquitetura

### Arquivos novos

**`src/pages/Usuarios.jsx`** — clone estrutural de `src/pages/Slots.jsx`:
`useCollection('users', { sort: 'email' })` para ler, modal de criar/editar, `useConfirm`
para ativar/desativar, e `LoadingState`/`ErrorState`/`EmptyState` para os três estados.

**`src/pages/MinhaConta.jsx`** — formulário pequeno. Email e papel como texto fixo
(nenhum dos dois é editável pelo próprio usuário) e a troca de senha.

**`src/lib/userGuards.js`** — lógica pura das guardas, sem React e sem PocketBase, para
poder ser testada em Node:

- `canChangeRole(users, targetId, currentUserId)` → `{ ok, reason }`
- `canDeactivate(users, targetId, currentUserId)` → `{ ok, reason }`

### Arquivos tocados

| Arquivo | Mudança |
|---|---|
| `src/App.jsx` | Duas rotas dentro de `RequireAuth`/`Layout` |
| `src/components/Layout.jsx` | Item `/usuarios` com `adminOnly: true`; item `/minha-conta` sem flag; email do rodapé (linhas 92-96) vira link |
| `src/pages/Login.jsx` | Barrar conta inativa (G-4) |
| `src/lib/pbError.js` | Novo `mapPbFieldErrors(err)`, sem tocar no `mapPbError` existente |

### Fluxo de dados

Toda escrita passa pelo `storage.js` existente — nenhuma chamada direta ao `pb` além das
que já existem. `users` está deliberadamente fora do `OWNED` (`src/lib/storage.js:47`),
então `addItem`/`updateItem` não injetam `owner`.

| Ação | Chamada |
|---|---|
| Listar | `useCollection('users', { sort: 'email' })` |
| Criar | `addItem('users', { email, name, password, passwordConfirm, role, active: true })` |
| Editar | `updateItem('users', id, { name, role })` |
| Ativar/desativar | `updateItem('users', id, { active })` |
| Própria senha | `updateItem('users', meuId, { oldPassword, password, passwordConfirm })` |

## Comportamento

### `/usuarios` (admin)

Lista com email, nome, papel, situação. Ações: **Novo usuário**, **Editar**,
**Desativar/Reativar**. Não existe apagar (D-4).

Criar pede email, nome, senha (≥8) + confirmação e papel — que **começa em `funcionario`**,
o menor privilégio, exigindo escolha deliberada para promover. Ao escolher `funcionario`, a
tela avisa que a pessoa vai começar com o app vazio — só o catálogo compartilhado — porque
`pages`, `personas`, `technical_specs`, `generated_prompts` e `image_prompts` são
owner-scoped (`deploy/roles/rules.js:11-38`). O aviso é informativo, não bloqueia.

Editar altera nome e papel. **O email é texto fixo**: o PocketBase rejeita a troca por
admin (400 `validation_values_mismatch`), pois exige o fluxo de confirmação por email, que
depende do SMTP — desligado nesta instância. Errou o email ao criar? Crie de novo e
desative o errado.

### `/minha-conta` (todos)

Mostra email e papel como texto. Troca de senha pede senha atual, nova e confirmação.
Em caso de sucesso, aplica G-3.

**O nome também não é editável aqui**, embora o servidor permita. Nome é responsabilidade
do admin, em `/usuarios`, para manter uma única tela dona do cadastro. Se isso incomodar na
prática, é um acréscimo de uma linha depois.

### Rotas e papel

As rotas não são bloqueadas por papel — o `adminOnly` do `Layout.jsx` só esconde o item do
menu, como já acontece com as outras 11 telas de admin. Um funcionário que digite
`/usuarios` na barra de endereço vê a lista **vazia**, porque o servidor devolve 0
registros para ele. Nenhum dado vaza; a defesa é a API rule, não a navegação.

## Guardas

| # | Guarda | Por quê |
|---|---|---|
| G-1 | Papel e situação desabilitados na própria linha | O servidor deixa o admin se auto-desativar (armadilha 1) |
| G-2 | Bloquear rebaixar/desativar o **último admin ativo** | Evita deixar a instância sem nenhum administrador |
| G-3 | Após trocar a própria senha: `pb.authStore.clear()` + volta pro `/login` com "Senha alterada, entre de novo" | Sem isso o app fica fantasma (armadilha 2) |
| G-4 | No `Login.jsx`, se `record.active !== true`: limpa o authStore e mostra "Conta desativada. Fale com o administrador." | Inativo hoje loga e cai no app fantasma (armadilha 3) |

G-1 e G-2 rodam no cliente. Duas abas simultâneas ainda conseguiriam furar G-2 — o
backstop é o superuser do PocketBase, que ignora todas as regras. Não é, e não deve ser
descrita como, uma trava de servidor.

G-4 é UX, não segurança: a defesa real são as API rules, que já negam tudo ao inativo.

## Tratamento de erros

`mapPbError` cobre 401/403/404/5xx/sem-conexão, mas não os 400 de validação — que aqui são
o caso comum. O novo `mapPbFieldErrors(err)` lê `err.response.data` e devolve um objeto
`{ campo: mensagem }` em pt-BR — `{}` quando o erro não é um 400 de validação, deixando o
chamador cair no `mapPbError` de sempre. **As seis strings travadas do mapa atual não são
alteradas.**

Códigos já confirmados experimentalmente: `validation_required`,
`validation_min_text_constraint`, `validation_not_unique`, `validation_values_mismatch`.

**Pendência para o plano resolver:** o código exato devolvido quando a `oldPassword` está
errada ainda não foi verificado. Verificar contra o staging antes de escrever a mensagem —
não inventar.

## Verificação

Lógica pura em `src/lib/userGuards.js`, testada por `src/lib/__tests__/userGuards.test.js`,
script `node` puro no estilo dos sete testes já existentes (o repo não tem framework de
teste; `package.json` só traz `dev`/`build`/`preview`).

Casos mínimos: não posso mudar meu próprio papel; não posso me desativar; não posso
rebaixar o último admin ativo; posso rebaixar um admin quando existe outro ativo;
inativos não contam para "último admin ativo".

A UI não tem como ser testada automaticamente neste repo. Verificação: `npm run build`
mais smoke manual no staging (criar, editar, desativar, reativar, trocar a própria senha e
confirmar o logout forçado; tentar logar com conta desativada) antes de promover para
produção.

## Fora de escopo

Apagar usuário pela tela · resetar senha de terceiro · trocar email · qualquer mudança nas
regras de owner-scoping ou no que o papel `funcionario` enxerga · fluxo de "esqueci minha
senha" (exigiria SMTP, hoje desligado).

## Riscos conhecidos

- **Senha esquecida continua dependendo do Alex.** Sem D-2 e sem SMTP, a única saída é o
  admin do PocketBase com superuser. É consequência aceita de D-2, não descuido.
- **`deploy/roles/smoke-test.js:100` tem senha em código.** A conta `smoke@example.com` foi
  removida de produção em 2026-08-06, mas rodar o smoke test contra prod recria a conta com
  senha conhecida. Correção fora do escopo desta tela; vale um commit à parte.
