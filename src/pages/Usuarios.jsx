import { useState } from 'react'
import { Plus, Edit2, X, Loader2, Users, UserCheck, UserX } from 'lucide-react'
import pb from '../lib/pb'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { canChangeRole, canDeactivate } from '../lib/userGuards'
import { mapPbFieldErrors, MSG_SENHA_CURTA, MSG_SENHAS_NAO_CONFEREM, MSG_CAMPO_OBRIGATORIO } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'

const ROLE_LABEL = { admin: 'Administrador', funcionario: 'Funcionário' }
// Papel padrão = menor privilégio. Promover exige escolha deliberada.
const emptyForm = { email: '', name: '', password: '', passwordConfirm: '', role: 'funcionario' }

// PocketBase esconde `email` de auth records com emailVisibility=false — e
// registros criados antes desta correção (ou por qualquer outro caminho) não
// têm o campo no payload. Sem fallback, a linha da lista, a confirmação de
// desativação e o modal de edição ficam em branco para essas contas.
function displayIdentity(u) {
  return u?.email || u?.name || u?.id || ''
}

// Campos que têm parágrafo de erro visível em cada modo do modal — usado
// para decidir se um 400 por campo pode virar setFieldErrors ou precisa
// cair no inlineError (ver save()).
const FIELD_ERROR_SLOTS = { create: ['email', 'password', 'passwordConfirm'], edit: [] }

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
      if (!form.email.trim()) return setFieldErrors({ email: MSG_CAMPO_OBRIGATORIO })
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
          // Sem isto o registro nasce com email oculto (default do PocketBase
          // para auth records) e some da lista/confirmação/modal — não é um
          // campo manage-guardado, então um admin comum pode setá-lo.
          emailVisibility: true,
        })
      }
      setShowModal(false)
      setForm(emptyForm) // não deixa senha em texto puro sobrevivendo no state
      refetch()
    } catch (err) {
      const fields = mapPbFieldErrors(err)
      const fieldKeys = Object.keys(fields)
      if (fieldKeys.length === 0) {
        setInlineError('Não foi possível salvar. Tente de novo.')
      } else {
        // Nem todo campo devolvido pelo servidor tem parágrafo de erro visível
        // no modo atual do modal (ex.: em edição, email/password não têm
        // slot algum). Sem isto o setFieldErrors some em silêncio — qualquer
        // campo sem slot cai no inlineError, que sempre é renderizado.
        const slots = FIELD_ERROR_SLOTS[editing ? 'edit' : 'create']
        const withoutSlot = fieldKeys.filter(f => !slots.includes(f))
        setFieldErrors(fields)
        if (withoutSlot.length > 0) {
          setInlineError(withoutSlot.map(f => fields[f]).join(' '))
        }
      }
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
        message: `Desativar ${displayIdentity(u)}?`,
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

  // Calculado uma vez por render (era chamado 3x dentro do JSX do modal).
  // editing && ... encurta para null/false sem chamar canChangeRole com id inválido.
  const roleGuard = editing ? canChangeRole(users, editing.id, meId) : null

  function closeModal() {
    setShowModal(false)
    setInlineError('')
    setFieldErrors({})
  }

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
        // Um admin sempre vê pelo menos a própria linha — chegar aqui com 0
        // registros só acontece para um funcionário que abriu /usuarios sem
        // ter acesso à tela. "Crie o primeiro usuário" seria uma ação que
        // essa pessoa não pode executar.
        <EmptyState icon={Users} heading="Sem acesso" body="Você não tem acesso a esta tela." />
      ) : (
        <div className="bg-dark-800 border border-dark-600 rounded-xl divide-y divide-dark-600">
          {users.map(u => {
            const deactGuard = canDeactivate(users, u.id, meId)
            const blockToggle = u.active && !deactGuard.ok
            return (
              <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white truncate">
                    {displayIdentity(u)}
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
              <button onClick={closeModal}><X className="w-5 h-5 text-gray-400" /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="label">Email</label>
                {editing ? (
                  <>
                    <p className="text-sm text-white">{displayIdentity(editing)}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      O email não pode ser alterado. Para trocar, crie outro usuário e desative este.
                    </p>
                  </>
                ) : (
                  <>
                    <input type="email" className="input-field" value={form.email} onChange={e => set('email', e.target.value)} />
                    {fieldErrors.email && <p className="text-sm text-brand-red mt-1">{fieldErrors.email}</p>}
                  </>
                )}
              </div>

              <div>
                <label className="label">Nome</label>
                <input type="text" className="input-field" value={form.name} onChange={e => set('name', e.target.value)} />
              </div>

              {!editing && (
                <>
                  <div>
                    <label className="label">Senha</label>
                    <input type="password" autoComplete="new-password" className="input-field"
                           value={form.password} onChange={e => set('password', e.target.value)} />
                    {fieldErrors.password && <p className="text-sm text-brand-red mt-1">{fieldErrors.password}</p>}
                    <p className="text-xs text-gray-500 mt-1">Mínimo de 8 caracteres. Passe para a pessoa com segurança.</p>
                  </div>
                  <div>
                    <label className="label">Confirmar senha</label>
                    <input type="password" autoComplete="new-password" className="input-field"
                           value={form.passwordConfirm} onChange={e => set('passwordConfirm', e.target.value)} />
                    {fieldErrors.passwordConfirm && <p className="text-sm text-brand-red mt-1">{fieldErrors.passwordConfirm}</p>}
                  </div>
                </>
              )}

              <div>
                <label className="label">Papel</label>
                <select className="select-field" value={form.role}
                        disabled={!!roleGuard && !roleGuard.ok}
                        onChange={e => set('role', e.target.value)}>
                  <option value="funcionario">Funcionário</option>
                  <option value="admin">Administrador</option>
                </select>
                {roleGuard && !roleGuard.ok && (
                  <p className="text-xs text-gray-500 mt-1">{roleGuard.reason}</p>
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
              <button onClick={closeModal}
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
