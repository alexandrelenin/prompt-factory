import PocketBase from 'pocketbase'

const PB_URL = import.meta.env.VITE_PB_URL || 'https://prompt-factory-pb.readclarito.com'

// Single shared client. AUTH-06: never construct `new PocketBase()` outside this module.
const pb = new PocketBase(PB_URL)

// Disable the SDK's implicit auto-cancellation globally. By default the SDK
// derives a request key from method+path and auto-cancels any in-flight request
// that shares it — so N parallel ops on one collection (Promise.all saveAll /
// bulk speech insert / bulk status update, or concurrent direct getCollection
// reads in promptEngine) cancel each other and silently drop work
// ("Salvar Todos saved only 3", "Erro IA: request aborted (autocancelled)").
// This is SAFE: useCollection.js does NOT rely on implicit auto-cancel — it uses
// unique requestKeys + explicit pb.cancelRequest(key) in cleanup, which keeps
// working with auto-cancellation off. storage.js mutations also pass
// requestKey:null as belt-and-suspenders. See useCollection.js / storage.js Pitfall 1.
pb.autoCancellation(false)

// 401 interceptor — when any SDK call hits an unauthorized response, clear the
// local auth state. RequireAuth.jsx subscribes to authStore.onChange and will
// navigate to /login via React Router (<Navigate>), preserving the current
// location in state.from. No hard reload — bulk-in-progress state is preserved.
pb.afterSend = function (response, data) {
  if (response.status === 401) {
    pb.authStore.clear()
  }
  return data
}

export default pb
export { PB_URL }
