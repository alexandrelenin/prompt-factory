export default function EmptyState({ icon: Icon, heading, body }) {
  return (
    <div className="card text-center py-12">
      {Icon && <Icon className="w-10 h-10 text-gray-500 mx-auto mb-3" />}
      <h3 className="text-sm font-medium text-gray-400 mb-1">{heading}</h3>
      <p className="text-sm text-gray-500">{body}</p>
    </div>
  )
}
