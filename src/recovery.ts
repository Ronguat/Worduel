const retryKey = 'worduel:lastFirestoreReload'
const cooldown = 60_000

function isFirestoreAssertion(error: unknown) {
  const message = error instanceof Error ? error.message : error
  return typeof message === 'string' && /FIRESTORE \([^)]+\) INTERNAL ASSERTION FAILED:/i.test(message)
}

// A failed Firestore queue rejects even enableNetwork(). Reload this tab once to
// create a fresh client, keeping the match URL and never replaying a write.
function reserveReload() {
  try {
    const now = Date.now()
    const last = Number(sessionStorage.getItem(retryKey))
    if (last && now - last < cooldown) return false
    sessionStorage.setItem(retryKey, String(now))
    return true
  } catch {
    // Without a durable loop guard, leave the retry to the player.
    return false
  }
}

let recovering = false

export function recoverFirestore(error: unknown) {
  if (!isFirestoreAssertion(error)) return false
  if (recovering) return true
  recovering = true

  // Keep this outside the React tree so a failed listener or cleanup can't unmount it.
  const dialog = document.createElement('dialog')
  dialog.className = 'recovery'
  dialog.setAttribute('aria-labelledby', 'recovery-title')
  dialog.oncancel = (event) => event.preventDefault()
  dialog.onkeydown = (event) => event.stopPropagation()
  const title = document.createElement('h2')
  title.id = 'recovery-title'
  title.setAttribute('aria-live', 'polite')
  const hint = document.createElement('p')
  hint.textContent = 'When you’re back, check your last move before trying again.'
  dialog.append(title, hint)
  document.body.append(dialog)
  dialog.showModal()

  function reconnect() {
    if (!navigator.onLine) {
      title.textContent = 'You’re offline. We’ll reconnect when you’re back online.'
      window.addEventListener('online', reconnect, { once: true })
      return
    }
    title.textContent = 'Reconnecting to Worduel…'
    window.setTimeout(() => {
      if (!navigator.onLine) return reconnect()
      if (reserveReload()) return location.reload()

      title.textContent = 'We lost the connection to Worduel.'
      const retry = document.createElement('button')
      retry.className = 'btn'
      retry.textContent = 'Try again'
      retry.onclick = () => location.reload()
      dialog.append(retry)
      retry.focus()
    }, 2000)
  }
  reconnect()
  return true
}
