import { AlertTriangle, Loader2, PlayCircle } from 'lucide-react'

export default function LotePanel({
  pages, activeImageSlots, isAdmin,
  bulkError, bulkSelectedPageIds, bulkQty, bulkStartDate, bulkDays,
  useAiScenes, aiScenesQty, aiStatus, bulkRunning, bulkSummary,
  setBulkQty, setBulkStartDate, setBulkDays, setUseAiScenes, setAiScenesQty,
  toggleBulkPage, handleRunBulk,
}) {
  return (
      <div className="card mt-6">
        {/* Bulk (imagem) — feature primária: gera um lote de image_prompts a partir dos slots ativos */}
        <h3 className="text-base font-semibold text-white mb-1">Gerar em lote (imagem)</h3>
        <p className="text-xs text-gray-500 mb-4">Cria vários prompts de uma vez a partir dos slots ativos. Selecione as páginas e clique em "Gerar lote".</p>

        {bulkError && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-brand-red/10 text-brand-red flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {bulkError}
          </div>
        )}

        {activeImageSlots.length === 0 && (
          <p className="mb-4 text-sm text-brand-yellow">
            Nenhum slot de imagem ativo — {isAdmin
              ? 'cadastre ao menos um na aba "Slots"'
              : 'peça a um admin para cadastrar um slot'} antes de gerar um lote.
          </p>
        )}

        <div className="mb-4">
          <label className="label mb-2 block">Páginas</label>
          {pages.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhuma página ativa.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {pages.map(page => {
                const isSelected = bulkSelectedPageIds.includes(page.id)
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => toggleBulkPage(page.id)}
                    className={`p-2 rounded-lg border text-left text-xs transition ${
                      isSelected ? 'border-brand-primary bg-brand-primary/10 text-white' : 'border-dark-600 text-gray-400 hover:border-dark-500'
                    }`}
                  >
                    {page.page_name}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="label">Qtd por dia/página</label>
            <input
              type="number"
              min="1"
              max="20"
              className="input-field"
              value={bulkQty}
              onChange={e => setBulkQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <div>
            <label className="label">Data inicial</label>
            <input type="date" className="input-field" value={bulkStartDate} onChange={e => setBulkStartDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Nº de dias</label>
            <input
              type="number"
              min="1"
              max="31"
              className="input-field"
              value={bulkDays}
              onChange={e => setBulkDays(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
        </div>

        {/* Fase 4 — backfill de cenas por IA (opcional, antes de gerar o lote) */}
        <div className="mb-4 p-3 rounded-lg border border-dark-600 bg-dark-800/50">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-gray-300 font-medium">Cenas novas por IA</p>
              <p className="text-xs text-gray-500 mt-1">
                Antes de gerar, cria cenas image-native novas (GPT-4o-mini) e salva no catálogo. ~$0,002 por 8 cenas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUseAiScenes(v => !v)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition ${
                useAiScenes ? 'bg-brand-yellow/15 text-brand-yellow border border-brand-yellow/40' : 'bg-dark-700 text-gray-400 border border-dark-600'
              }`}
            >
              {useAiScenes ? 'IA ativada' : 'Usar IA'}
            </button>
          </div>
          {useAiScenes && (
            <div className="mt-3 flex items-center gap-3">
              <label className="label mb-0 text-xs">Qtd de cenas novas</label>
              <input
                type="number" min="1" max="20"
                className="input-field w-24"
                value={aiScenesQty}
                onChange={e => setAiScenesQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </div>
          )}
          {aiStatus && <p className="mt-2 text-xs text-gray-300">{aiStatus}</p>}
        </div>

        <button
          onClick={handleRunBulk}
          disabled={bulkRunning || activeImageSlots.length === 0}
          className="btn-primary flex items-center gap-2"
        >
          {bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          {bulkRunning ? 'Gerando…' : 'Gerar lote'}
        </button>

        {bulkSummary && (
          <p className="mt-4 text-sm text-gray-300">
            <span className="text-brand-green font-medium">{bulkSummary.generated} gerados</span>
            {', '}
            <span className="text-brand-yellow font-medium">{bulkSummary.dropped} pulados (pool insuficiente)</span>
            {bulkSummary.failed > 0 && (
              <>
                {', '}
                <span className="text-brand-red font-medium">{bulkSummary.failed} falharam ao salvar</span>
              </>
            )}
          </p>
        )}
      </div>
  )
}
