import { pbDateOnly } from '../../lib/dates'
import { Filter, FileText } from 'lucide-react'

export default function FilaPanel({
  pages, filteredImagePrompts,
  filterImgPageId, filterImgDate, filterImgKind,
  setFilterImgPageId, setFilterImgDate, setFilterImgKind,
  handleExportImageJson, handleExportImageMd, handleMarkUsed,
}) {
  return (
      <div className="card mt-6">
        {/* Task 1.4 — Fila de imagem: lista + filtro (página/data) + export JSON-imagem */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-400">Fila de imagem</h3>
            {filteredImagePrompts.length > 0 && (
              <p className="text-xs text-gray-500 mt-1">
                {filteredImagePrompts.filter(r => r.status === 'generated').length} gerados · {filteredImagePrompts.filter(r => r.status === 'posted').length} postados
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              className="select-field text-xs w-48"
              value={filterImgPageId}
              onChange={e => setFilterImgPageId(e.target.value)}
            >
              <option value="">Todas as páginas</option>
              {pages.map(p => <option key={p.id} value={p.id}>{p.page_name}</option>)}
            </select>
            <input
              type="date"
              className="select-field text-xs"
              value={filterImgDate}
              onChange={e => setFilterImgDate(e.target.value)}
            />
            <select
              className="select-field text-xs w-32"
              value={filterImgKind}
              onChange={e => setFilterImgKind(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="photo">Photo</option>
              <option value="quote">Quote</option>
            </select>
            {(filterImgPageId || filterImgDate || filterImgKind) && (
              <button onClick={() => { setFilterImgPageId(''); setFilterImgDate(''); setFilterImgKind('') }} className="text-xs text-gray-500 hover:text-white">
                Limpar filtros
              </button>
            )}
            <button
              onClick={handleExportImageJson}
              disabled={filteredImagePrompts.length === 0}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta a fila de imagem filtrada como JSON"
            >
              <FileText className="w-3 h-3" /> JSON-imagem
            </button>
            <button
              onClick={handleExportImageMd}
              disabled={filteredImagePrompts.length === 0}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta a fila de imagem filtrada como Markdown"
            >
              <FileText className="w-3 h-3" /> MD-imagem
            </button>
          </div>
        </div>

        {filteredImagePrompts.length === 0 ? (
          <p className="text-gray-500 text-sm py-4 text-center">
            Nenhum prompt de imagem para este filtro.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredImagePrompts.map(r => (
              <div key={r.id} className="flex items-center gap-3 p-3 rounded-lg bg-dark-800 border border-dark-700">
                <span className={`text-xs px-2 py-1 rounded font-medium ${
                  r.image_kind === 'quote' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-brand-green/10 text-brand-green'
                }`}>
                  {r.image_kind === 'quote' ? 'Quote' : 'Photo'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-300 truncate">{r.title}</p>
                  <p className="text-xs text-gray-500">{r.code}</p>
                </div>
                <span className="text-xs text-gray-500 whitespace-nowrap">{pbDateOnly(r.production_date)}</span>
                {r.status === 'generated' ? (
                  <button
                    onClick={() => handleMarkUsed(r.id)}
                    className="text-xs px-2 py-1 rounded font-medium hover:bg-brand-green/20 text-brand-green border border-brand-green/30 hover:border-brand-green/60 transition"
                    title="Marcar como postado"
                  >
                    Marcar usado
                  </button>
                ) : r.status === 'posted' ? (
                  <span className="text-xs px-2 py-1 rounded font-medium bg-brand-green/10 text-brand-green">
                    Postado
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
  )
}
