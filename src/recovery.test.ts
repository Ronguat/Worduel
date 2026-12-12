import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const assertion = 'FIRESTORE (11.10.0) INTERNAL ASSERTION FAILED: Unexpected state'
const reload = vi.fn()
const storage = new Map<string, string>()
const dialog = { append: vi.fn(), setAttribute: vi.fn(), showModal: vi.fn() }
const title = { setAttribute: vi.fn(), textContent: '' }
const retry = { focus: vi.fn(), onclick: vi.fn(), textContent: '' }

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.useFakeTimers()
  storage.clear()
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout }))
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('location', { reload })
  vi.stubGlobal('sessionStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) })
  const elements = { dialog, h2: title, button: retry, p: {} }
  vi.stubGlobal('document', {
    body: { append: vi.fn() },
    createElement: (tag: keyof typeof elements) => elements[tag],
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('handles the original listener assertion and subsequent queue failure only once', async () => {
  const { recoverFirestore } = await import('./recovery')
  expect(recoverFirestore('@firebase/firestore: ' + assertion + ' (ID: ca9) CONTEXT: {"ve":-1}')).toBe(true)
  expect(recoverFirestore(new Error(assertion + ' (ID: b815)'))).toBe(true)
  expect(dialog.showModal).toHaveBeenCalledOnce()
  expect(title.textContent).toContain('Reconnecting')
  expect(reload).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(reload).toHaveBeenCalledOnce()
})

it('leaves ordinary network and game errors alone', async () => {
  const { recoverFirestore } = await import('./recovery')
  expect(recoverFirestore(new Error('FirebaseError: unavailable'))).toBe(false)
  expect(recoverFirestore(new Error('Invalid guess'))).toBe(false)
  expect(dialog.showModal).not.toHaveBeenCalled()
})

it('waits for connectivity even if the connection drops during the delay', async () => {
  const { recoverFirestore } = await import('./recovery')
  recoverFirestore(new Error(assertion + ' (ID: b815)'))
  vi.stubGlobal('navigator', { onLine: false })
  vi.runAllTimers()
  expect(title.textContent).toContain('offline')
  expect(reload).not.toHaveBeenCalled()
  vi.stubGlobal('navigator', { onLine: true })
  window.dispatchEvent(new Event('online'))
  vi.runAllTimers()
  expect(reload).toHaveBeenCalledOnce()
})

it('offers manual retry after a second crash in the same tab', async () => {
  for (let i = 0; i < 2; i++) {
    vi.resetModules()
    const { recoverFirestore } = await import('./recovery')
    recoverFirestore(assertion)
    vi.runAllTimers()
  }
  expect(reload).toHaveBeenCalledOnce()
  expect(retry.textContent).toBe('Try again')
  retry.onclick()
  expect(reload).toHaveBeenCalledTimes(2)
})

it('avoids a reload loop when session storage is blocked', async () => {
  vi.stubGlobal('sessionStorage', undefined)
  const { recoverFirestore } = await import('./recovery')
  recoverFirestore(assertion)
  vi.runAllTimers()
  expect(reload).not.toHaveBeenCalled()
  expect(retry.focus).toHaveBeenCalledOnce()
})
