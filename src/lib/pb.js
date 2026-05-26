import PocketBase from 'pocketbase'

const PB_URL = import.meta.env.VITE_PB_URL || 'https://pb.institutosintonia.com.br'

// Single shared client. AUTH-06: never construct `new PocketBase()` outside this module.
const pb = new PocketBase(PB_URL)

// 401 interceptor — when any SDK call hits an unauthorized response, clear the
// local auth state and redirect to /login preserving the current path as ?next=.
// Skip the redirect when already on /login to avoid a loop.
pb.afterSend = function (response, data) {
  if (response.status === 401) {
    pb.authStore.clear()
    const onLoginPage = window.location.pathname.endsWith('/login')
    if (!onLoginPage) {
      const next = window.location.pathname + window.location.search
      window.location.assign(`/prompt-factory/login?next=${encodeURIComponent(next)}`)
    }
  }
  return data
}

export default pb
export { PB_URL }
