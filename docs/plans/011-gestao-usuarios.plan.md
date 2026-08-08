# Tela de gestão de usuários — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao app duas telas — `/usuarios` (admin gerencia pessoas) e `/minha-conta` (cada um troca a própria senha) — para que nenhuma dessas operações exija o superuser do PocketBase.

**Architecture:** Duas páginas React independentes que escrevem exclusivamente pelo `storage.js` já existente. A lógica que pode ser testada (guardas de segurança e tradução de erro de validação) vive em dois módulos puros, sem React e sem PocketBase, testados por scripts `node`. As páginas copiam a forma de `src/pages/Slots.jsx`.

**Tech Stack:** React 18 + Vite, react-router-dom, PocketBase JS SDK (via `src/lib/pb.js`), lucide-react, Tailwind. Sem dependência nova.

**Spec:** `docs/plans/011-gestao-usuarios.md` — leia antes de começar.

## Global Constraints

- **Toda escrita passa pelo `storage.js`** (`addItem`/`updateItem`). Nenhuma chamada nova direta ao `pb` para escrever. `users` está fora do `OWNED` (`src/lib/storage.js:47`), então não há injeção de `owner`.
- **Não alterar as seis strings travadas do `mapPbError`** (`src/lib/pbError.js:13-28`). O tradutor novo é uma função separada no mesmo arquivo.
- **Nenhuma mudança nas API rules do PocketBase.** O servidor já sustenta tudo que estas telas fazem — verificado em staging e prod (`deploy/roles/rules.js:78-84`).
- **Não existe apagar usuário** em lugar nenhum desta implementação.
- **O email nunca é editável** depois da criação. O PocketBase rejeita com 400 `validation_values_mismatch`.
- **Senha mínima: 8 caracteres** — é o que o servidor exige.
- **Todo texto de interface em pt-BR.**
- **Rotas não são bloqueadas por papel**; só o item de menu é escondido, igual às outras 11 telas admin.

---

### Task 1: Guardas puras (`userGuards.js`)

**Files:**
- Create: `src/lib/userGuards.js`
- Test: `src/lib/__tests__/userGuards.test.js`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `countActiveAdmins(users: Array<{role, active}>) => number`
  - `canChangeRole(users, targetId: string, currentUserId: string) => { ok: boolean, reason: string }`
  - `canDeactivate(users, targetId: string, currentUserId: string) => { ok: boolean, reason: string }`
  - `reason` é `''` quando `ok` é `true`.

- [ ] **Step 1: Escreva o teste que falha**

Crie `src/lib/__tests__/userGuards.test.js`:

```js
/**
 * userGuards.test.js — guardas da tela de usuários (Plan 011).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/userGuards.test.js
 * Testa o módulo REAL src/lib/userGuards.js (puro, sem deps de storage/pb).
 *
 * As guardas existem porque o SERVIDOR não protege estes casos: um admin
 * consegue desativar a si mesmo e ficar com o app inútil (verificado em
 * staging, 2026-08-07).
 */
import { countActiveAdmins, canChangeRole, canDeactivate } from '../userGuards.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}

const U = (id, role, active) => ({ id, role, active })
const EU = 'me'

// ── countActiveAdmins ─────────────────────────────────────────────────────
eq(countActiveAdmins([]), 0, 'lista vazia → 0')
eq(countActiveAdmins([U('a', 'admin', true), U('b', 'admin', true)]), 2, 'dois admins ativos')
eq(countActiveAdmins([U('a', 'admin', true), U('b', 'admin', false)]), 1, 'admin inativo não conta')
eq(countActiveAdmins([U('a', 'funcionario', true)]), 0, 'funcionário não conta')

// ── canChangeRole ─────────────────────────────────────────────────────────
const doisAdmins = [U(EU, 'admin', true), U('outro', 'admin', true)]
eq(canChangeRole(doisAdmins, 'outro', EU), { ok: true, reason: '' }, 'rebaixa admin havendo outro')
eq(canChangeRole(doisAdmins, EU, EU),
   { ok: false, reason: 'Você não pode alterar o próprio papel' }, 'não altera o próprio papel')

const soEu = [U(EU, 'admin', true), U('func', 'funcionario', true)]
eq(canChangeRole(soEu, 'func', EU), { ok: true, reason: '' }, 'promover funcionário é livre')

const umAdminOutro = [U(EU, 'funcionario', true), U('adm', 'admin', true)]
eq(canChangeRole(umAdminOutro, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'não rebaixa o último admin ativo')

const adminMaisInativo = [U(EU, 'funcionario', true), U('adm', 'admin', true), U('velho', 'admin', false)]
eq(canChangeRole(adminMaisInativo, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'admin inativo não salva o último ativo')

eq(canChangeRole(doisAdmins, 'fantasma', EU),
   { ok: false, reason: 'Registro não encontrado' }, 'alvo inexistente')

// ── canDeactivate ─────────────────────────────────────────────────────────
eq(canDeactivate(doisAdmins, 'outro', EU), { ok: true, reason: '' }, 'desativa admin havendo outro')
eq(canDeactivate(doisAdmins, EU, EU),
   { ok: false, reason: 'Você não pode desativar a própria conta' }, 'não desativa a si mesmo')
eq(canDeactivate(soEu, 'func', EU), { ok: true, reason: '' }, 'desativa funcionário')
eq(canDeactivate(umAdminOutro, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'não desativa o último admin ativo')
eq(canDeactivate(doisAdmins, 'fantasma', EU),
   { ok: false, reason: 'Registro não encontrado' }, 'alvo inexistente')

console.log(`userGuards.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
```

- [ ] **Step 2: Rode para confirmar que falha**

Run: `node src/lib/__tests__/userGuards.test.js`
Expected: FAIL — `Cannot find module '../userGuards.js'`

- [ ] **Step 3: Implemente o mínimo**

Crie `src/lib/userGuards.js`:

```js
/**
 * userGuards.js — regras de proteção da tela de usuários (Plan 011).
 *
 * Puro: sem React, sem PocketBase. Recebe a lista já carregada e decide.
 *
 * Por que existe: o servidor NÃO impede que um admin altere o próprio papel
 * nem desative a própria conta (verificado em staging, 2026-08-07). Depois
 * disso toda regra falha e o app fica inútil para essa pessoa. Estas guardas
 * rodam no cliente — duas abas simultâneas ainda conseguiriam furar a do
 * "último admin". O backstop real é o superuser do PocketBase.
 */

const SELF_ROLE     = 'Você não pode alterar o próprio papel'
const SELF_DEACTIVE = 'Você não pode desativar a própria conta'
const LAST_ADMIN    = 'Este é o último admin ativo'
const NOT_FOUND     = 'Registro não encontrado'

const OK = { ok: true, reason: '' }
const deny = reason => ({ ok: false, reason })

export function countActiveAdmins(users) {
  return (users ?? []).filter(u => u.role === 'admin' && u.active === true).length
}

function checkTarget(users, targetId, currentUserId, selfReason) {
  if (targetId === currentUserId) return deny(selfReason)
  const target = (users ?? []).find(u => u.id === targetId)
  if (!target) return deny(NOT_FOUND)
  // Só admins ATIVOS sustentam a instância — rebaixar/desativar o último
  // deixaria ninguém capaz de gerenciar usuários pelo app.
  if (target.role === 'admin' && target.active === true && countActiveAdmins(users) <= 1) {
    return deny(LAST_ADMIN)
  }
  return OK
}

export function canChangeRole(users, targetId, currentUserId) {
  return checkTarget(users, targetId, currentUserId, SELF_ROLE)
}

export function canDeactivate(users, targetId, currentUserId) {
  return checkTarget(users, targetId, currentUserId, SELF_DEACTIVE)
}
```

- [ ] **Step 4: Rode para confirmar que passa**

Run: `node src/lib/__tests__/userGuards.test.js`
Expected: `userGuards.test.js: 15 passed, 0 failed`

- [ ] **Step 5: Commit**

```bash
git add src/lib/userGuards.js src/lib/__tests__/userGuards.test.js
git commit -m "feat(011): guardas puras de papel e desativação de usuário"
```

---

### Task 2: Tradução dos erros de validação (`mapPbFieldErrors`)

**Files:**
- Modify: `src/lib/pbError.js` (adicionar ao fim; **não tocar** em `mapPbError`)
- Test: `src/lib/__tests__/pbFieldErrors.test.js`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `mapPbFieldErrors(err) => { [campo: string]: string }` — objeto vazio `{}` quando o erro não é um 400 de validação, para o chamador cair no `mapPbError` de sempre.
  - `MSG_SENHA_CURTA: string` e `MSG_SENHAS_NAO_CONFEREM: string` — as Tasks 4 e 5 importam estas constantes para a pré-validação local. **Nenhuma tela repete o literal.**

Todos os códigos abaixo foram confirmados contra o staging em 2026-08-07. Não invente outros.

- [ ] **Step 1: Escreva o teste que falha**

Crie `src/lib/__tests__/pbFieldErrors.test.js`:

```js
/**
 * pbFieldErrors.test.js — tradução dos 400 de validação (Plan 011).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/pbFieldErrors.test.js
 *
 * Os códigos aqui NÃO são chute: foram observados contra o PocketBase de
 * staging em 2026-08-07 (ver docs/plans/011-gestao-usuarios.md).
 */
import { mapPbFieldErrors } from '../pbError.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}
const err = data => ({ status: 400, response: { data } })

eq(mapPbFieldErrors(err({ email: { code: 'validation_not_unique' } })),
   { email: 'Já existe um usuário com este email' }, 'email duplicado')

eq(mapPbFieldErrors(err({ password: { code: 'validation_min_text_constraint' } })),
   { password: 'A senha precisa de pelo menos 8 caracteres' }, 'senha curta')

eq(mapPbFieldErrors(err({ passwordConfirm: { code: 'validation_values_mismatch' } })),
   { passwordConfirm: 'As senhas não conferem' }, 'confirmação não bate')

eq(mapPbFieldErrors(err({ oldPassword: { code: 'validation_invalid_old_password' } })),
   { oldPassword: 'Senha atual incorreta' }, 'senha atual errada')

eq(mapPbFieldErrors(err({ email: { code: 'validation_required' } })),
   { email: 'Campo obrigatório' }, 'campo em branco')

eq(mapPbFieldErrors(err({ nome: { code: 'codigo_desconhecido' } })),
   { nome: 'Valor inválido' }, 'código desconhecido cai no genérico')

eq(mapPbFieldErrors(err({
     password: { code: 'validation_required' },
     passwordConfirm: { code: 'validation_required' },
   })),
   { password: 'Campo obrigatório', passwordConfirm: 'Campo obrigatório' }, 'dois campos de uma vez')

// Não-validação → {} para o chamador usar mapPbError
eq(mapPbFieldErrors({ status: 403, response: { data: {} } }), {}, '403 → vazio')
eq(mapPbFieldErrors({ status: 404 }), {}, '404 sem data → vazio')
eq(mapPbFieldErrors(null), {}, 'null → vazio')
eq(mapPbFieldErrors({ status: 400 }), {}, '400 sem data → vazio')
eq(mapPbFieldErrors({ status: 400, response: { data: {} } }), {}, '400 com data vazio → vazio')

console.log(`pbFieldErrors.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
```

- [ ] **Step 2: Rode para confirmar que falha**

Run: `node src/lib/__tests__/pbFieldErrors.test.js`
Expected: FAIL — `mapPbFieldErrors is not a function`

- [ ] **Step 3: Implemente o mínimo**

Adicione ao **fim** de `src/lib/pbError.js`, sem alterar o que já existe:

```js
/**
 * Traduz os 400 de validação do PocketBase para mensagem por campo.
 *
 * O mapPbError acima cobre 401/403/404/5xx/sem-conexão, mas não o 400 de
 * validação — que é o caso comum ao criar usuário e trocar senha. Esta função
 * é um caminho SEPARADO de propósito: as seis strings travadas do mapa acima
 * não mudam.
 *
 * Devolve {} quando o erro não é um 400 de validação, para o chamador cair no
 * mapPbError de sempre.
 *
 * Códigos observados contra o PocketBase de staging em 2026-08-07.
 */
// Exportadas: as telas pré-validam senha antes de ir ao servidor e precisam
// mostrar exatamente a frase que o servidor mostraria. Uma fonte da verdade —
// nenhuma tela repete o literal.
export const MSG_SENHA_CURTA         = 'A senha precisa de pelo menos 8 caracteres'
export const MSG_SENHAS_NAO_CONFEREM = 'As senhas não conferem'

const FIELD_CODE_MESSAGES = {
  'email:validation_not_unique':                 'Já existe um usuário com este email',
  'password:validation_min_text_constraint':     MSG_SENHA_CURTA,
  'passwordConfirm:validation_values_mismatch':  MSG_SENHAS_NAO_CONFEREM,
  'oldPassword:validation_invalid_old_password': 'Senha atual incorreta',
}

const CODE_MESSAGES = {
  validation_required:             'Campo obrigatório',
  validation_not_unique:           'Valor já em uso',
  validation_min_text_constraint:  'Valor curto demais',
  validation_values_mismatch:      'Os valores não conferem',
  validation_invalid_old_password: 'Senha atual incorreta',
}

export function mapPbFieldErrors(err) {
  if (err?.status !== 400) return {}
  const data = err?.response?.data
  if (!data || typeof data !== 'object') return {}

  const out = {}
  for (const [field, info] of Object.entries(data)) {
    const code = info?.code
    out[field] =
      FIELD_CODE_MESSAGES[`${field}:${code}`] ??
      CODE_MESSAGES[code] ??
      'Valor inválido'
  }
  return out
}
```

- [ ] **Step 4: Rode para confirmar que passa**

Run: `node src/lib/__tests__/pbFieldErrors.test.js`
Expected: `pbFieldErrors.test.js: 12 passed, 0 failed`

- [ ] **Step 5: Commit**

```bash
git add src/lib/pbError.js src/lib/__tests__/pbFieldErrors.test.js
git commit -m "feat(011): mapPbFieldErrors traduz os 400 de validação por campo"
```

---

### Task 3: Login barra conta desativada e exibe aviso (G-4 + suporte a G-3)

**Files:**
- Modify: `src/pages/Login.jsx`

**Interfaces:**
- Consumes: nada das tasks anteriores.
- Produces: `/login` passa a ler `location.state.notice` (string) e exibi-la como aviso. A Task 4 depende disso para a mensagem pós-troca de senha.

Hoje um usuário com `active=false` **loga normalmente** e cai num app que devolve 0 registros em tudo, sem mensagem (verificado em staging). Isto é correção de UX — a segurança já é feita pelas API rules.

- [ ] **Step 1: Barrar a conta inativa**

Em `src/pages/Login.jsx`, dentro do `handleSubmit`, troque o corpo do `try`:

```jsx
    try {
      const auth = await pb.collection('users').authWithPassword(email, password)
      // G-4: authWithPassword NÃO olha o campo `active`. Sem esta checagem a
      // pessoa desativada entra e cai num app que responde 0 registros em tudo,
      // com cara de quebrado em vez de bloqueado.
      if (auth?.record?.active !== true) {
        pb.authStore.clear()
        setError('Conta desativada. Fale com o administrador.')
        setSubmitting(false)
        return
      }
      navigate(next, { replace: true })
    } catch (err) {
```

- [ ] **Step 2: Exibir o aviso vindo de outra tela**

Ainda em `src/pages/Login.jsx`, logo depois da linha `const nextParam = searchParams.get('next')`, acrescente:

```jsx
  // Aviso passado por outra tela via navigate('/login', { state: { notice } }).
  // Hoje só a /minha-conta usa, depois da troca de senha (G-3).
  const notice = location.state?.notice || ''
```

E no formulário, imediatamente **antes** do bloco `{error && ...}`:

```jsx
          {notice && !error && (
            <p className="text-sm text-brand-primary" role="status">{notice}</p>
          )}
```

- [ ] **Step 3: Verifique que compila**

Run: `npm run build`
Expected: build conclui sem erro.

- [ ] **Step 4: Verificação manual no staging**

Contra `https://staging-prompt-factory.readclarito.com`, com uma conta de teste desativada pelo superuser:

1. Logar com a conta desativada → deve aparecer "Conta desativada. Fale com o administrador." e **não** entrar.
2. Logar com conta ativa → entra normalmente.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Login.jsx
git commit -m "fix(011): login barra conta desativada e exibe aviso de outra tela"
```

---

### Task 4: Tela `/minha-conta` (G-3)

**Files:**
- Create: `src/pages/MinhaConta.jsx`
- Modify: `src/App.jsx`, `src/components/Layout.jsx`

**Interfaces:**
- Consumes: `mapPbFieldErrors` da Task 2; `location.state.notice` da Task 3.
- Produces: rota `/minha-conta`, acessível a qualquer usuário autenticado.

- [ ] **Step 1: Crie a página**

Crie `src/pages/MinhaConta.jsx`:

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Loader2 } from 'lucide-react'
import pb from '../lib/pb'
import { updateItem } from '../lib/storage'
import { mapPbFieldErrors, MSG_SENHA_CURTA, MSG_SENHAS_NAO_CONFEREM } from '../lib/pbError'

const ROLE_LABEL = { admin: 'Administrador', funcionario: 'Funcionário' }

export default function MinhaConta() {
  const navigate = useNavigate()
  const me = pb.authStore.record
  const [form, setForm] = useState({ oldPassword: '', password: '', passwordConfirm: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)

  function set(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    setFieldErrors(e => ({ ...e, [field]: '' }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    setFieldErrors({})
    setInlineError('')

    // Checagens locais só para evitar ida ao servidor no óbvio — o servidor
    // valida de novo e a mensagem dele passa pelo mapPbFieldErrors.
    if (form.password.length < 8) {
      return setFieldErrors({ password: MSG_SENHA_CURTA })
    }
    if (form.password !== form.passwordConfirm) {
      return setFieldErrors({ passwordConfirm: MSG_SENHAS_NAO_CONFEREM })
    }

    setSaving(true)
    try {
      await updateItem('users', me.id, {
        oldPassword:     form.oldPassword,
        password:        form.password,
        passwordConfirm: form.passwordConfirm,
      })
      // G-3: o servidor invalida o token na troca de senha, mas o SDK não
      // percebe — authStore.isValid segue true e as listagens passam a voltar
      // 0 registros com status 200, sem nenhum 401 para o interceptor de
      // pb.js pegar. Sem este clear o app fica com cara de vazio, não de
      // deslogado. (Verificado em staging, 2026-08-07.)
      pb.authStore.clear()
      navigate('/login', { replace: true, state: { notice: 'Senha alterada. Entre novamente.' } })
    } catch (err) {
      const fields = mapPbFieldErrors(err)
      if (Object.keys(fields).length > 0) setFieldErrors(fields)
      else setInlineError('Não foi possível alterar a senha. Tente de novo.')
      setSaving(false)
    }
  }

  const input = 'w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-primary focus:outline-none'

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-bold text-white mb-1">Minha conta</h1>
      <p className="text-sm text-gray-500 mb-6">Seus dados de acesso.</p>

      <div className="bg-dark-800 border border-dark-600 rounded-xl p-5 mb-4 space-y-3">
        <div>
          <p className="text-xs text-gray-500">Email</p>
          <p className="text-sm text-white">{me?.email}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Papel</p>
          <p className="text-sm text-white">{ROLE_LABEL[me?.role] ?? me?.role}</p>
        </div>
        <p className="text-xs text-gray-500">
          Email, nome e papel são alterados por um administrador na tela de Usuários.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-dark-800 border border-dark-600 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-medium text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-brand-primary" /> Trocar senha
        </h2>

        <div>
          <label htmlFor="old-password" className="block text-sm font-medium text-gray-300 mb-1">Senha atual</label>
          <input id="old-password" type="password" required autoComplete="current-password" className={input}
                 value={form.oldPassword} onChange={e => set('oldPassword', e.target.value)} />
          {fieldErrors.oldPassword && <p className="text-sm text-brand-red mt-1">{fieldErrors.oldPassword}</p>}
        </div>

        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-gray-300 mb-1">Nova senha</label>
          <input id="new-password" type="password" required autoComplete="new-password" className={input}
                 value={form.password} onChange={e => set('password', e.target.value)} />
          {fieldErrors.password && <p className="text-sm text-brand-red mt-1">{fieldErrors.password}</p>}
          <p className="text-xs text-gray-500 mt-1">Mínimo de 8 caracteres.</p>
        </div>

        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-300 mb-1">Confirmar nova senha</label>
          <input id="confirm-password" type="password" required autoComplete="new-password" className={input}
                 value={form.passwordConfirm} onChange={e => set('passwordConfirm', e.target.value)} />
          {fieldErrors.passwordConfirm && <p className="text-sm text-brand-red mt-1">{fieldErrors.passwordConfirm}</p>}
        </div>

        {inlineError && <p className="text-sm text-brand-red">{inlineError}</p>}

        <p className="text-xs text-gray-500">Ao trocar a senha você será deslogado e precisará entrar de novo.</p>

        <button type="submit" disabled={saving}
                className="w-full bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg py-2.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving ? 'Salvando…' : 'Trocar senha'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Registre a rota**

Em `src/App.jsx`, adicione o import junto dos outros e a rota dentro do bloco `<Route element={<Layout />}>`:

```jsx
import MinhaConta from './pages/MinhaConta'
```

```jsx
          <Route path="/minha-conta" element={<MinhaConta />} />
```

- [ ] **Step 3: Coloque no menu e transforme o email do rodapé em link**

Em `src/components/Layout.jsx`:

Acrescente `UserCog` à lista de ícones importados de `lucide-react` e o item ao fim de `navItems` (sem `adminOnly` — todos veem):

```jsx
  { path: '/minha-conta', icon: UserCog, label: 'Minha conta' },
```

E troque o parágrafo do email (linhas 92-96) por um link para a mesma tela:

```jsx
          {userEmail && (
            <NavLink
              to="/minha-conta"
              onClick={() => setSidebarOpen(false)}
              className="block text-xs text-gray-500 hover:text-brand-primary truncate mb-2 transition-colors"
              title={userEmail}
            >
              {userEmail}
            </NavLink>
          )}
```

- [ ] **Step 4: Verifique que compila**

Run: `npm run build`
Expected: build conclui sem erro.

- [ ] **Step 5: Verificação manual no staging**

1. Entrar, abrir `/minha-conta` pelo menu **e** clicando no email do rodapé.
2. Trocar a senha com a **senha atual errada** → "Senha atual incorreta", continua logado.
3. Nova senha com 5 caracteres → "A senha precisa de pelo menos 8 caracteres".
4. Confirmação diferente → "As senhas não conferem".
5. Troca válida → cai no `/login` com "Senha alterada. Entre novamente."; entrar com a senha nova funciona e com a antiga não.

- [ ] **Step 6: Commit**

```bash
git add src/pages/MinhaConta.jsx src/App.jsx src/components/Layout.jsx
git commit -m "feat(011): tela /minha-conta com troca de senha e logout forçado"
```

---

### Task 5: Tela `/usuarios` (G-1, G-2, aviso de funcionário)

**Files:**
- Create: `src/pages/Usuarios.jsx`
- Modify: `src/App.jsx`, `src/components/Layout.jsx`

**Interfaces:**
- Consumes: `canChangeRole`/`canDeactivate` da Task 1; `mapPbFieldErrors` da Task 2.
- Produces: rota `/usuarios`, item de menu com `adminOnly: true`.

- [ ] **Step 1: Crie a página**

Crie `src/pages/Usuarios.jsx`:

```jsx
import { useState } from 'react'
import { Plus, Edit2, X, Loader2, Users, UserCheck, UserX } from 'lucide-react'
import pb from '../lib/pb'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { canChangeRole, canDeactivate } from '../lib/userGuards'
import { mapPbFieldErrors, MSG_SENHA_CURTA, MSG_SENHAS_NAO_CONFEREM } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'

const ROLE_LABEL = { admin: 'Administrador', funcionario: 'Funcionário' }
// Papel padrão = menor privilégio. Promover exige escolha deliberada.
const emptyForm = { email: '', name: '', password: '', passwordConfirm: '', role: 'funcionario' }

export default function Usuarios() {
  const { data: users, loading, error, refetch } = useCollection('users', { sort: 'email' })
  const { confirm, modal } = useConfirm()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [fieldErrors, setFieldErrors] = useState({})
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null)

  const meId = pb.authStore.record?.id

  if (loading) return <LoadingState label="Carregando usuários…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  function openNew() {
    setEditing(null); setForm(emptyForm)
    setFieldErrors({}); setInlineError(''); setShowModal(true)
  }

  function openEdit(u) {
    setEditing(u)
    setForm({ email: u.email, name: u.name ?? '', password: '', passwordConfirm: '', role: u.role })
    setFieldErrors({}); setInlineError(''); setShowModal(true)
  }

  function set(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    setFieldErrors(e => ({ ...e, [field]: '' }))
  }

  async function save() {
    if (saving) return
    setFieldErrors({}); setInlineError('')

    if (editing) {
      // G-1/G-2: só o papel pode mudar aqui, e nem sempre.
      if (form.role !== editing.role) {
        const g = canChangeRole(users, editing.id, meId)
        if (!g.ok) return setInlineError(g.reason)
      }
    } else {
      if (!form.email.trim()) return setFieldErrors({ email: 'Campo obrigatório' })
      if (form.password.length < 8) return setFieldErrors({ password: MSG_SENHA_CURTA })
      if (form.password !== form.passwordConfirm) return setFieldErrors({ passwordConfirm: MSG_SENHAS_NAO_CONFEREM })
    }

    setSaving(true)
    try {
      if (editing) {
        // O email NÃO vai no corpo: o PocketBase rejeita a troca por admin
        // (400 validation_values_mismatch) porque exige confirmação por email,
        // e o SMTP desta instância está desligado.
        await updateItem('users', editing.id, { name: form.name.trim(), role: form.role })
      } else {
        await addItem('users', {
          email:           form.email.trim(),
          name:            form.name.trim(),
          password:        form.password,
          passwordConfirm: form.passwordConfirm,
          role:            form.role,
          active:          true,
        })
      }
      setShowModal(false)
      refetch()
    } catch (err) {
      const fields = mapPbFieldErrors(err)
      if (Object.keys(fields).length > 0) setFieldErrors(fields)
      else setInlineError('Não foi possível salvar. Tente de novo.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(u) {
    if (u.active) {
      const g = canDeactivate(users, u.id, meId)
      if (!g.ok) return
      const ok = await confirm({
        title: 'Desativar usuário',
        message: `Desativar ${u.email}?`,
        details: 'A pessoa deixa de conseguir usar o app. Nada é apagado e dá para reativar depois.',
        confirmLabel: 'Desativar',
        danger: true,
      })
      if (!ok) return
    }
    setActionId(u.id)
    try {
      await updateItem('users', u.id, { active: !u.active })
      refetch()
    } catch {
      setInlineError('Não foi possível alterar a situação deste usuário.')
    } finally {
      setActionId(null)
    }
  }

  const input = 'w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-primary focus:outline-none'

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Usuários</h1>
          <p className="text-sm text-gray-500">Quem tem acesso ao Prompt Factory.</p>
        </div>
        <button onClick={openNew}
                className="flex items-center gap-2 bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg px-4 py-2 transition-colors">
          <Plus className="w-4 h-4" /> Novo usuário
        </button>
      </div>

      {inlineError && <p className="text-sm text-brand-red mb-4">{inlineError}</p>}

      {(users ?? []).length === 0 ? (
        <EmptyState icon={Users} heading="Nenhum usuário" body="Crie o primeiro usuário para começar." />
      ) : (
        <div className="bg-dark-800 border border-dark-600 rounded-xl divide-y divide-dark-600">
          {users.map(u => {
            const deactGuard = canDeactivate(users, u.id, meId)
            const blockToggle = u.active && !deactGuard.ok
            return (
              <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white truncate">
                    {u.email}
                    {u.id === meId && <span className="text-xs text-gray-500 ml-2">(você)</span>}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {u.name || '—'} · {ROLE_LABEL[u.role] ?? u.role} · {u.active ? 'Ativo' : 'Inativo'}
                  </p>
                </div>
                <button onClick={() => openEdit(u)} title="Editar"
                        className="p-2 text-gray-400 hover:text-white hover:bg-dark-700 rounded-lg transition-colors">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => toggleActive(u)}
                        disabled={blockToggle || actionId === u.id}
                        title={blockToggle ? deactGuard.reason : (u.active ? 'Desativar' : 'Reativar')}
                        className="p-2 text-gray-400 hover:text-white hover:bg-dark-700 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                  {actionId === u.id
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : u.active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                </button>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl p-5 w-full max-w-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{editing ? 'Editar usuário' : 'Novo usuário'}</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Email</label>
                {editing ? (
                  <>
                    <p className="text-sm text-white">{editing.email}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      O email não pode ser alterado. Para trocar, crie outro usuário e desative este.
                    </p>
                  </>
                ) : (
                  <>
                    <input type="email" className={input} value={form.email} onChange={e => set('email', e.target.value)} />
                    {fieldErrors.email && <p className="text-sm text-brand-red mt-1">{fieldErrors.email}</p>}
                  </>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Nome</label>
                <input type="text" className={input} value={form.name} onChange={e => set('name', e.target.value)} />
              </div>

              {!editing && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">Senha</label>
                    <input type="password" autoComplete="new-password" className={input}
                           value={form.password} onChange={e => set('password', e.target.value)} />
                    {fieldErrors.password && <p className="text-sm text-brand-red mt-1">{fieldErrors.password}</p>}
                    <p className="text-xs text-gray-500 mt-1">Mínimo de 8 caracteres. Passe para a pessoa com segurança.</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">Confirmar senha</label>
                    <input type="password" autoComplete="new-password" className={input}
                           value={form.passwordConfirm} onChange={e => set('passwordConfirm', e.target.value)} />
                    {fieldErrors.passwordConfirm && <p className="text-sm text-brand-red mt-1">{fieldErrors.passwordConfirm}</p>}
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Papel</label>
                <select className={input} value={form.role}
                        disabled={editing && !canChangeRole(users, editing.id, meId).ok}
                        onChange={e => set('role', e.target.value)}>
                  <option value="funcionario">Funcionário</option>
                  <option value="admin">Administrador</option>
                </select>
                {editing && !canChangeRole(users, editing.id, meId).ok && (
                  <p className="text-xs text-gray-500 mt-1">{canChangeRole(users, editing.id, meId).reason}</p>
                )}
                {form.role === 'funcionario' && (
                  <p className="text-xs text-gray-500 mt-1">
                    O funcionário começa com o app vazio: páginas, personas, prompts e imagens
                    pertencem a quem os criou. Ele só enxerga o catálogo compartilhado.
                  </p>
                )}
                {form.role === 'admin' && (
                  <p className="text-xs text-gray-500 mt-1">
                    O administrador enxerga e pode apagar os dados de todos, inclusive a fila de produção.
                  </p>
                )}
              </div>

              {inlineError && <p className="text-sm text-brand-red">{inlineError}</p>}
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={() => setShowModal(false)}
                      className="flex-1 text-sm text-gray-400 hover:text-white py-2 rounded-lg hover:bg-dark-700 transition-colors">
                Cancelar
              </button>
              <button onClick={save} disabled={saving}
                      className="flex-1 bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg py-2 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal}
    </div>
  )
}
```

- [ ] **Step 2: Registre a rota**

Em `src/App.jsx`:

```jsx
import Usuarios from './pages/Usuarios'
```

```jsx
          <Route path="/usuarios" element={<Usuarios />} />
```

- [ ] **Step 3: Coloque no menu (admin)**

Em `src/components/Layout.jsx`, acrescente `Users` aos ícones importados e o item a `navItems`, junto do bloco `adminOnly` (depois de `/export-templates`):

```jsx
  { path: '/usuarios', icon: Users, label: 'Usuários', adminOnly: true },
```

- [ ] **Step 4: Confirme que os testes puros continuam passando**

Run: `node src/lib/__tests__/userGuards.test.js && node src/lib/__tests__/pbFieldErrors.test.js`
Expected: ambos com `0 failed`.

- [ ] **Step 5: Verifique que compila**

Run: `npm run build`
Expected: build conclui sem erro.

- [ ] **Step 6: Verificação manual no staging**

Contra `https://staging-prompt-factory.readclarito.com`, logado como admin:

1. `/usuarios` aparece no menu; a lista traz todos os usuários.
2. Criar usuário com email já existente → "Já existe um usuário com este email".
3. Criar com senha de 5 caracteres → "A senha precisa de pelo menos 8 caracteres".
4. Criar funcionário válido → aparece na lista; o aviso do papel apareceu antes de salvar.
5. Na **sua própria linha**: o seletor de papel está desabilitado com a razão, e o botão de desativar está desabilitado.
6. Crie um segundo admin. Agora, editando esse segundo admin, o seletor de papel fica habilitado (existem dois admins ativos). Desative-o e tente rebaixar o restante → o seletor trava com "Este é o último admin ativo".
7. Desativar o funcionário criado → some do acesso; logar com ele cai em "Conta desativada" (Task 3).
8. Reativar → volta a entrar.
9. Editar nome de outro usuário → salva. O email aparece como texto fixo, sem campo.
10. Entrar como funcionário e digitar `/usuarios` na barra de endereço → lista vazia, nenhum dado de terceiros.

- [ ] **Step 7: Commit**

```bash
git add src/pages/Usuarios.jsx src/App.jsx src/components/Layout.jsx
git commit -m "feat(011): tela /usuarios com criação, papel, ativação e guardas"
```

---

## Fechamento

Depois da Task 5, antes de promover:

- [ ] Rodar a suíte inteira: `for f in src/lib/__tests__/*.test.js; do node "$f" || break; done`
- [ ] `npm run build`
- [ ] Merge da branch `011-gestao-usuarios` na `main` → o staging deploya sozinho no push (GitHub App).
- [ ] Rodar a verificação manual das Tasks 3, 4 e 5 no staging.
- [ ] Só então promover para produção pela API do Coolify (uuid `marv90lu59ix8894wbjzqaqe`), conforme `docs/plans/HANDOFF.md`.
- [ ] Criar o usuário do parceiro pela tela nova, com papel de administrador — era o pedido que originou este plano.
