import { useEffect, useRef, useState } from 'react'
import { findGifs, GifRateLimited, type Gif } from '../game/gifs'

/** Search box over a grid of GIFs: trending until you type, then search results. Picking one sends it. */
export function GifPicker({ onPick }: { onPick: (gif: Gif) => void }) {
  const [query, setQuery] = useState('')
  const [gifs, setGifs] = useState<Gif[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    let live = true
    const q = query.trim()
    // wait for a pause in typing, and skip single letters, to stay well inside the hourly limit
    const timer = window.setTimeout(
      () => {
        if (q.length === 1) return
        findGifs(q).then(
          (found) => {
            if (!live) return
            setGifs(found)
            setError(null)
          },
          (e) => {
            if (!live) return
            console.warn('GIF search failed', e)
            setError(e instanceof GifRateLimited ? 'Too many GIF searches this hour. Try again later.' : "Couldn't load GIFs.")
          },
        )
      },
      q ? 450 : 0,
    )
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query])

  return (
    <div className="gif-picker">
      <input
        ref={inputRef}
        className="gif-search"
        type="search"
        value={query}
        placeholder="Search KLIPY"
        aria-label="Search GIFs"
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="gif-results">
        {error ? (
          <div className="gif-note">{error}</div>
        ) : gifs === null ? (
          <div className="gif-note">Loading…</div>
        ) : gifs.length === 0 ? (
          <div className="gif-note">No GIFs found.</div>
        ) : (
          <div className="gif-grid">
            {gifs.map((g) => (
              <button key={g.id} onClick={() => onPick(g)} title={g.title || 'GIF'} aria-label={`Send GIF: ${g.title || 'untitled'}`}>
                <img src={g.preview} alt="" loading="lazy" style={{ aspectRatio: `${g.width} / ${g.height}` }} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="gif-credit">Powered by KLIPY</div>
    </div>
  )
}
