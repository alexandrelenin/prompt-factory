import { useState } from 'react'
import { addItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import { copyToClipboard } from '../lib/exportUtils'
import { generateApiKey, sha256Hex } from '../lib/apiKeyGen'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { KeyRound, Copy, Trash2, Loader2 } from 'lucide-react'

const API_BASE = `${window.location.origin}/api/v1`
const fmt = d => (d ? new Date(d).toLocaleString('pt-BR') : '—')

// Chaves da API v1 de leitura (plano 011; contrato em docs/API.md). A chave aparece UMA vez;
// o banco guarda só o sha256. Revogar = apagar (o servidor esquece em até 60 s).
export default function ApiKeys() {
  const { data: keys, loading, error, refetch } = useCollection('api_keys', { sort: '-created' })
  const { confirm, modal } = useConfirm()
  const [name, setName] = useState('')
  const [newKey, setNewKey] = useState(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  if (loading) return <LoadingState label="Carregando chaves…" />
  if (error) return <ErrorState message={error.message} onRetry={refetch} />

  async function generate(e) {
    e.preventDefault()
    if (!name.trim()) return setMsg('Dê um nome (ex.: claude, yesbot)')
    setBusy(true); setMsg('')
    try {
      const key = generateApiKey()
      await addItem('api_keys', { name: name.trim(), key_hash: await sha256Hex(key), key_prefix: key.slice(0, 12) })
      setNewKey(key); setCopied(false); setName(''); refetch()
    } catch (err) {
      setMsg(mapPbError(err))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    await copyToClipboard(newKey)
    setCopied(true)
  }

  async function revoke(k) {
    const ok = await confirm({ message: `Revogar a chave "${k.name}"? Quem usa para de acessar em até 1 minuto.`, danger: true, confirmLabel: 'Revogar' })
    if (!ok) return
    try {
      await deleteItem('api_keys', k.id)
      refetch()
    } catch (err) {
      setMsg(mapPbError(err))
    }
  }

  return (
    <div className="space-y-6">
      {modal}
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><KeyRound size={22} /> Chaves de API</h1>
        <p className="text-gray-400 text-sm mt-1">
          Para seus agentes lerem páginas, personas, falas e prompts em JSON. Comece por <code>GET {API_BASE}</code>.
        </p>
      </div>

      <form onSubmit={generate} className="flex gap-2">
        <input className="input-field flex-1" placeholder="Nome de quem vai usar (ex.: claude)" value={name} onChange={e => setName(e.target.value)} maxLength={64} />
        <button className="btn-primary flex items-center gap-2 disabled:opacity-50" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Gerar chave
        </button>
      </form>
      {msg && <p className="text-brand-red text-sm">{msg}</p>}

      {newKey && (
        <div className="card border border-brand-green/40 space-y-3">
          <p className="font-semibold">Copie agora. Esta chave não será mostrada de novo.</p>
          <div className="flex gap-2">
            <code className="flex-1 break-all bg-dark-700 p-2 rounded">{newKey}</code>
            <button type="button" className="btn-secondary flex items-center gap-1" onClick={copy}><Copy size={16} /> {copied ? 'Copiada' : 'Copiar'}</button>
          </div>
          <pre className="text-xs text-gray-400 whitespace-pre-wrap">{`curl -A meu-agente/1.0 -H "Authorization: Bearer ${newKey}" ${API_BASE}`}</pre>
          <button type="button" className="btn-secondary" onClick={() => setNewKey(null)}>Já copiei</button>
        </div>
      )}

      {!keys?.length ? (
        <EmptyState icon={KeyRound} heading="Nenhuma chave ainda" body="Gere uma chave acima e entregue ao agente que vai ler os dados." />
      ) : (
        <table className="w-full text-sm">
          <thead className="text-gray-400 text-left">
            <tr><th className="py-2">Nome</th><th>Chave</th><th>Criada</th><th>Último uso</th><th /></tr>
          </thead>
          <tbody>
            {keys.map(k => (
              <tr key={k.id} className="border-t border-dark-600">
                <td className="py-2">{k.name}</td>
                <td><code>{k.key_prefix}…</code></td>
                <td>{fmt(k.created)}</td>
                <td>{fmt(k.last_used_at)}</td>
                <td className="text-right">
                  <button className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red" onClick={() => revoke(k)} title="Revogar"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
