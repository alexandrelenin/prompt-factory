import { useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'

export function useConfirm() {
  const [state, setState] = useState(null) // { message, title?, details?, confirmLabel?, danger?, resolve } | null

  const confirm = (opts) => new Promise(res => setState({ ...opts, resolve: res }))

  const modal = state && (
    <ConfirmModal
      {...state}
      onConfirm={() => { state.resolve(true); setState(null) }}
      onCancel={() => { state.resolve(false); setState(null) }}
    />
  )

  return { confirm, modal }
}
