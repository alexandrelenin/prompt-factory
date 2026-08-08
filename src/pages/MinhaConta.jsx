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
