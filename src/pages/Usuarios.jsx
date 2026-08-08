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
