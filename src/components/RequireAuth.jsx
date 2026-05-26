import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import pb from '../lib/pb'

// AUTH-07 + AUTH-05: gates every nested route behind authentication,
// proactively refreshes the token in the background, and keeps the route
// tree in sync with cross-tab logout/login via authStore.onChange.
export default function RequireAuth() {
  const location = useLocation()
  const [authValid, setAuthValid] = useState(pb.authStore.isValid)

  // Subscribe to authStore changes so logout in this tab (Layout button) or
  // a sibling tab triggers a re-render → <Navigate> kicks in.
  useEffect(() => {
    const unsub = pb.authStore.onChange(() => setAuthValid(pb.authStore.isValid))
    return () => unsub()
  }, [])

  // Proactive token refresh every 30 minutes. Failures are swallowed — the
  // next user-triggered API call will hit afterSend's 401 redirect if the
  // token has actually expired. This avoids redirecting users mid-session
  // from a transient network blip.
  useEffect(() => {
    if (!authValid) return
    const id = setInterval(() => {
      pb.collection('users').authRefresh().catch(() => {})
    }, 30 * 60 * 1000)
    return () => clearInterval(id)
  }, [authValid])

  if (!authValid) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  return <Outlet />
}
