import { useState, useMemo } from 'react'
import { X, Loader2 } from 'lucide-react'
import pb from '../lib/pb'

// Mesma chave de idempotência do script deploy/_archive/competitor-import/import-competitor-refs.js:
// sha256(text) em hex, truncado nos 16 primeiros caracteres. No browser usamos Web Crypto;
// o TextEncoder usa UTF-8, igual ao Buffer default do Node, então os hashes batem.
async function sha256Hex16(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
  return hex.slice(0, 16)
}

// Cada linha não-vazia (trimada) vira um competitor_ref.
function parseLines(raw) {
  return raw.split('\n').map(l => l.trim()).filter(Boolean)
}

export default function ImportCompetitorModal({ onClose }) {
  const [raw, setRaw] = useState('')
  const [type, setType] = useState('description')
  const [source, setSource] = useState('')
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const lines = useMemo(() => parseLines(raw), [raw])

  async function handleImport() {
    setError('')
    setImporting(true)
    setResult(null)
    try {
      // Dedup local por hash (linhas repetidas dentro do próprio lote).
      const seen = new Set()
      const unique = []
      for (const text of lines) {
        const hash = await sha256Hex16(text)
        if (seen.has(hash)) continue
        seen.add(hash)
        unique.push({ text, hash })
      }
      const localDupes = lines.length - unique.length

      // Loop sequencial. autoCancellation já é off global em pb.js; requestKey:null
      // como cinto-e-suspensório contra o auto-cancel do SDK.
      let inserted = 0
      let skipped = 0
      for (const { text, hash } of unique) {
        let exists = false
        try {
          await pb.collection('competitor_refs').getFirstListItem(`text_hash="${hash}"`, { requestKey: null })
          exists = true
        } catch (e) {
          if (e?.status !== 404) throw e // 404 = não existe → cria; outro erro → propaga
        }
        if (exists) { skipped++; continue }
        await pb.collection('competitor_refs').create({
          text,
          type,
          source: source.trim(),
          imported_at: new Date().toISOString(),
          text_hash: hash,
        }, { requestKey: null })
        inserted++
      }

      setResult({ inserted, skipped: skipped + localDupes })
    } catch (e) {
      if (e?.status === 403) {
        setError('Sem permissão: você precisa estar logado como admin para importar.')
      } else {
        setError(e?.message || 'Erro ao importar. Tente novamente.')
      }
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Importar Concorrente</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-gray-400" /></button>
        </div>

        {result ? (
          <div className="space-y-4">
            <div className="bg-brand-green/10 text-brand-green rounded-lg p-4 text-sm">
              ✅ {result.inserted} inserido(s), {result.skipped} pulado(s) (duplicados).
            </div>
            <div className="flex justify-end">
              <button onClick={onClose} className="btn-primary">Fechar</button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-sm text-gray-400">Cole os textos (uma frase por linha):</label>
              <textarea
                className="input-field w-full h-48 mt-1 font-mono text-sm"
                value={raw}
                onChange={e => setRaw(e.target.value)}
                placeholder={'Meu amor, comente de onde você é? 🥰\nVocê me escreveria um oi? 🙏'}
              />
            </div>

            <div className="flex items-start gap-6">
              <div>
                <label className="text-sm text-gray-400 block mb-1">Tipo:</label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                    <input type="radio" name="ctype" checked={type === 'description'} onChange={() => setType('description')} className="accent-brand-primary" />
                    Descrição (PT)
                  </label>
                  <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                    <input type="radio" name="ctype" checked={type === 'transcription'} onChange={() => setType('transcription')} className="accent-brand-primary" />
                    Transcrição (ES)
                  </label>
                </div>
              </div>
              <div className="flex-1">
                <label className="text-sm text-gray-400 block mb-1">Fonte:</label>
                <input
                  className="input-field w-full"
                  value={source}
                  onChange={e => setSource(e.target.value)}
                  placeholder="ex: Corazones que Conectan"
                />
              </div>
            </div>

            {error && <p className="text-brand-red text-sm">{error}</p>}

            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500">{lines.length} linha(s) detectada(s)</span>
              <div className="flex gap-2">
                <button onClick={onClose} className="btn-secondary" disabled={importing}>Cancelar</button>
                <button
                  onClick={handleImport}
                  disabled={importing || lines.length === 0}
                  className="btn-primary flex items-center gap-2"
                >
                  {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                  {importing ? 'Importando…' : `Importar ${lines.length}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
