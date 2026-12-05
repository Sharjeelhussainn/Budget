// Registers the offline worker and makes updates show up by themselves:
// checks for a new version whenever the app comes back to the screen,
// and reloads once the new version is ready (never while a pop-up is open).
export function setupUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || import.meta.env.MODE === 'preview-single') return
  const hadController = !!navigator.serviceWorker.controller
  let pending = false
  let reloaded = false
  const reload = () => {
    if (reloaded) return
    if (document.querySelector('[role=dialog]')) {
      pending = true
      return
    }
    reloaded = true
    location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) reload()
  })
  navigator.serviceWorker
    .register('./sw.js', { scope: './' })
    .then((reg) => {
      const check = () => {
        reg.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
        else if (pending) reload()
      })
      setInterval(check, 30 * 60 * 1000)
    })
    .catch(() => {})
}
