const TAB_LABELS = { lote: 'Lote', unico: 'Único', fila: 'Fila', slots: 'Slots' }

export default function TabBar({ tabs, activeTab, onSelect }) {
  return (
    <div className="flex gap-1 mb-6 border-b border-dark-700 overflow-x-auto">
      {tabs.map(tab => (
        <button
          key={tab}
          type="button"
          onClick={() => onSelect(tab)}
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition ${
            activeTab === tab
              ? 'border-brand-primary text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          {TAB_LABELS[tab]}
        </button>
      ))}
    </div>
  )
}
