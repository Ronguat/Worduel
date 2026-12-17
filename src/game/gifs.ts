// GIF search through KLIPY (Google closed Tenor's API in 2026). The key comes from VITE_KLIPY_KEY at build time (a
// GitHub repository variable for the deployed site, `.env.local` for local dev); without one the GIF button is
// hidden. Like the Firebase config it ends up in the page, so it isn't secret: a test-mode key allows 100 calls an
// hour, which is why results are cached and searches wait for a pause in typing.
const KEY = (import.meta.env.VITE_KLIPY_KEY as string | undefined) ?? ''

export const gifsEnabled = KEY !== ''

export interface Gif {
  id: string
  title: string
  /** small animated preview for the picker */
  preview: string
  /** what gets sent: a URL whose #w=…&h=… fragment lets the chat reserve its space before it loads */
  url: string
  width: number
  height: number
}

interface KlipyFile {
  url: string
  width: number
  height: number
}
type KlipySize = Partial<Record<'gif' | 'webp' | 'jpg' | 'mp4' | 'webm', KlipyFile>>
interface KlipyItem {
  id: number | string
  title?: string
  type: string
  file?: Partial<Record<'hd' | 'md' | 'sm' | 'xs', KlipySize>>
}

export class GifRateLimited extends Error {}

// KLIPY asks for an identifier that stays the same for a person; a random one per device keeps accounts out of it.
function customerId() {
  try {
    let id = localStorage.getItem('gifCustomerId')
    if (!id) localStorage.setItem('gifCustomerId', (id = crypto.randomUUID()))
    return id
  } catch {
    return 'worduel'
  }
}

const cache = new Map<string, Promise<Gif[]>>()

/** Trending GIFs for an empty query, otherwise a search. */
export function findGifs(query: string): Promise<Gif[]> {
  const q = query.trim().toLowerCase()
  let hit = cache.get(q)
  if (!hit) {
    hit = fetchGifs(q)
    cache.set(q, hit)
    hit.catch(() => cache.delete(q)) // let a failed search be retried
  }
  return hit
}

async function fetchGifs(q: string): Promise<Gif[]> {
  const params = new URLSearchParams({ per_page: '24', customer_id: customerId(), content_filter: 'medium', locale: 'us' })
  if (q) params.set('q', q)
  const res = await fetch(`https://api.klipy.com/api/v1/${encodeURIComponent(KEY)}/gifs/${q ? 'search' : 'trending'}?${params}`)
  if (res.status === 429) throw new GifRateLimited()
  if (!res.ok) throw new Error(`KLIPY ${res.status}`)
  const body = (await res.json()) as { data?: { data?: KlipyItem[] } }
  return (body.data?.data ?? []).flatMap((item) => {
    if (item.type !== 'gif') return [] // skip anything else the feed may carry, like ads
    const full = item.file?.md?.webp ?? item.file?.md?.gif
    const small = item.file?.sm?.webp ?? item.file?.sm?.gif ?? full
    if (!full || !small) return []
    const width = Math.round(full.width) || 220
    const height = Math.round(full.height) || 220
    return [
      {
        id: String(item.id),
        title: item.title ?? '',
        preview: small.url,
        url: `${full.url.split('#')[0]}#w=${width}&h=${height}`,
        width,
        height,
      },
    ]
  })
}

// A message that is nothing but a KLIPY media link shows as the GIF itself. Only KLIPY's own media hosts count, so a
// pasted link elsewhere stays a plain link.
const GIF_MESSAGE = /^https:\/\/static\d*\.klipy\.com\/[\w./-]+\.(?:gif|webp)(?:\?[^\s#]*)?(?:#w=(\d+)&h=(\d+))?$/

export function asGif(text: string): { src: string; width?: number; height?: number } | null {
  const m = GIF_MESSAGE.exec(text.trim())
  if (!m) return null
  return { src: text.trim().split('#')[0], width: m[1] ? Number(m[1]) : undefined, height: m[2] ? Number(m[2]) : undefined }
}
