import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAX_CHAT_LENGTH, markChatRead, replyRef, sendMessage, useTypingSender } from '../game/chat'
import { asGif, gifsEnabled, type Gif } from '../game/gifs'
import { hasFormatting } from '../game/markdown'
import { useStoredState } from '../hooks'
import type { ChatMessage, Match } from '../types'
import { EMOJI_CATEGORIES } from './emoji'
import { GifPicker } from './GifPicker'
import { Markdown } from './Markdown'

const RECENT_EMOJI = 16

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u

function timeLabel(t: number) {
  const d = new Date(t)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`
}

interface Props {
  match: Match
  me: string
  opponentName: string
  messages: ChatMessage[]
  /** the other player is typing a message */
  opponentTyping: boolean
  /** set when the chat is a drawer that can be closed */
  onClose?: () => void
}

export function Chat({ match, me, opponentName, messages, opponentTyping, onClose }: Props) {
  const matchId = match.id
  const [text, setText] = useStoredState(`chatDraft:${matchId}`, '')
  const [picker, setPicker] = useState<'emoji' | 'gif' | null>(null)
  const [recent, setRecent] = useStoredState<string[]>('recentEmoji', [])
  const emojiScroll = useRef<HTMLDivElement>(null)
  const togglePicker = (p: 'emoji' | 'gif') => setPicker((cur) => (cur === p ? null : p))
  const [error, setError] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [flashId, setFlashId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pressTimer = useRef<number>()
  const nameOf = (uid: string) => (uid === me ? 'You' : opponentName)
  const typing = useTypingSender(matchId, me)
  const edit = (next: string) => {
    setText(next)
    typing.typed(next)
  }

  const startReply = (m: ChatMessage) => {
    setReplyTo(m)
    inputRef.current?.focus()
  }

  // Phones have no right-click, so a long-press starts a reply instead.
  const pressHandlers = (m: ChatMessage) => ({
    onContextMenu: (e: React.MouseEvent) => {
      if (e.shiftKey) return // shift + right-click keeps the browser's own menu
      e.preventDefault()
      startReply(m)
    },
    onTouchStart: () => {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = window.setTimeout(() => {
        navigator.vibrate?.(10)
        startReply(m)
      }, 450)
    },
    onTouchMove: () => window.clearTimeout(pressTimer.current),
    onTouchEnd: () => window.clearTimeout(pressTimer.current),
    onTouchCancel: () => window.clearTimeout(pressTimer.current),
  })

  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlashId(id)
    window.setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1400)
  }

  // The emoji and GIF buttons sit beside a one-line message, then drop to a row underneath once it wraps, so a
  // longer message gets the box's full width. They stay underneath until the box is emptied, so the layout doesn't
  // flip back and forth as the text crosses the line.
  const [stacked, setStacked] = useState(false)

  // Grow the message box with its text, up to the max-height in CSS.
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    if (!text) {
      if (stacked) setStacked(false)
    } else if (!stacked) {
      const cs = getComputedStyle(el)
      const oneLine = parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
      if (text.includes('\n') || el.scrollHeight > oneLine + 4) setStacked(true)
    }
    el.style.height = `${el.scrollHeight + 2}px`
  }, [text, stacked])

  // Stay on the newest message when the list gets shorter (the message box growing, a reply or preview
  // appearing, a phone keyboard opening), unless you've scrolled up to read.
  const pinned = useRef(true)
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const onListScroll = () => {
    const el = listRef.current
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
  }

  const last = messages[messages.length - 1]
  const matchRef = useRef(match)
  matchRef.current = match
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
    if (last) markChatRead(matchRef.current, me, last)
  }, [matchId, me, last])

  // Show their typing bubble if you're at the bottom anyway.
  useEffect(() => {
    const el = listRef.current
    if (el && opponentTyping && pinned.current) el.scrollTop = el.scrollHeight
  }, [opponentTyping])

  const send = async () => {
    const t = text.trim()
    if (!t) return
    const reply = replyTo
    setText('')
    typing.stopped()
    setPicker(null)
    setReplyTo(null)
    setError(null)
    try {
      await sendMessage(matchId, me, t, reply ? replyRef(reply) : undefined)
    } catch (e) {
      console.error(e)
      setText(t)
      setReplyTo(reply)
      setError("Couldn't send. Check your connection and try again.")
    }
  }

  // Picking a GIF sends it straight away, as its own message (keeping any reply you'd started).
  const sendGif = async (gif: Gif) => {
    const reply = replyTo
    setPicker(null)
    setReplyTo(null)
    setError(null)
    try {
      await sendMessage(matchId, me, gif.url, reply ? replyRef(reply) : undefined)
    } catch (e) {
      console.error(e)
      setReplyTo(reply)
      setError("Couldn't send. Check your connection and try again.")
    }
  }

  const keepPinned = () => {
    const el = listRef.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }

  const insert = (emoji: string) => {
    setRecent((r) => [emoji, ...r.filter((e) => e !== emoji)].slice(0, RECENT_EMOJI))
    const el = inputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = (text.slice(0, start) + emoji + text.slice(end)).slice(0, MAX_CHAT_LENGTH)
    edit(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  return (
    <aside className={`chat ${onClose ? 'drawer' : ''}`} aria-label="Chat">
      <div className="chat-head">
        <span>Chat with {opponentName}</span>
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label="Close chat">
            ✕
          </button>
        )}
      </div>
      <div className="chat-list" ref={listRef} onScroll={onListScroll}>
        {messages.length === 0 && (
          <div className="chat-empty">
            {match.mode === 'team' ? 'No messages yet. Talk strategy. 🧠' : 'No messages yet. Talk some trash. 🗑️'}
            <div className="chat-tips">Right-click a message to reply (long-press on a phone).</div>
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1]
          const showTime = !prev || m.at - prev.at > 15 * 60 * 1000
          const gif = asGif(m.text)
          const big = !gif && !m.replyTo && m.text.length <= 12 && EMOJI_ONLY.test(m.text)
          const side = m.by === me ? 'mine' : 'theirs'
          return (
            <div key={m.id} id={`msg-${m.id}`} className={`msg ${side}`}>
              {showTime && <div className="chat-time">{timeLabel(m.at)}</div>}
              <div
                className={`bubble ${side} ${big ? 'big' : ''} ${gif ? 'gif' : ''} ${flashId === m.id ? 'flash' : ''}`}
                title={`${timeLabel(m.at)} · right-click to reply`}
                {...pressHandlers(m)}
              >
                {m.replyTo && (
                  <button
                    className="quote"
                    data-by={m.replyTo.by === me ? 'me' : 'them'}
                    onClick={() => jumpTo(m.replyTo!.id)}
                    aria-label={`Reply to ${nameOf(m.replyTo.by)}: ${m.replyTo.text}. Show original`}
                  >
                    <b>{nameOf(m.replyTo.by)}</b>
                    <span>{m.replyTo.text}</span>
                  </button>
                )}
                {gif ? (
                  <img
                    className="chat-gif"
                    src={gif.src}
                    alt="GIF"
                    style={gif.width && gif.height ? { aspectRatio: `${gif.width} / ${gif.height}` } : undefined}
                    onLoad={keepPinned}
                    draggable={false}
                  />
                ) : (
                  <Markdown text={m.text} />
                )}
              </div>
            </div>
          )
        })}
        {opponentTyping && (
          <div className="msg theirs" role="status" aria-label={`${opponentName} is typing`} title={`${opponentName} is typing`}>
            <div className="bubble theirs typing" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>
      {error && <div className="chat-error">{error}</div>}
      {picker === 'emoji' && (
        <div className="emoji-picker">
          <div className="emoji-tabs" aria-label="Jump to category">
            {EMOJI_CATEGORIES.map((c, i) => (
              <button
                key={c.name}
                title={c.name}
                aria-label={c.name}
                onClick={() => {
                  const sec = emojiScroll.current?.querySelector<HTMLElement>(`[data-cat="${i}"]`)
                  if (sec && emojiScroll.current) emojiScroll.current.scrollTop = sec.offsetTop // .emoji-scroll is position: relative
                }}
              >
                {c.icon}
              </button>
            ))}
          </div>
          <div className="emoji-scroll" ref={emojiScroll}>
            {[...(recent.length ? [{ name: 'Recent', emoji: recent }] : []), ...EMOJI_CATEGORIES].map((c) => {
              const i = EMOJI_CATEGORIES.findIndex((x) => x.name === c.name)
              return (
                <section key={c.name} data-cat={i >= 0 ? i : undefined}>
                  <h3>{c.name}</h3>
                  <div className="emoji-grid">
                    {c.emoji.map((e) => (
                      <button key={e} onClick={() => insert(e)}>
                        {e}
                      </button>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      )}
      {picker === 'gif' && <GifPicker onPick={(g) => void sendGif(g)} />}
      {replyTo && (
        <div className="reply-bar" data-by={replyTo.by === me ? 'me' : 'them'}>
          <button className="reply-target" onClick={() => jumpTo(replyTo.id)}>
            <b>Replying to {replyTo.by === me ? 'yourself' : opponentName}</b>
            <span>{replyRef(replyTo).text}</span>
          </button>
          <button className="icon-btn" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
            ✕
          </button>
        </div>
      )}
      {hasFormatting(text) && (
        <div className="md-preview" aria-label="Preview">
          <span>Preview</span>
          <div className="bubble mine">
            <Markdown text={text} />
          </div>
        </div>
      )}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        {/* the emoji and GIF buttons sit inside the message box so the text gets the width */}
        <div className={`chat-field ${stacked ? 'stacked' : ''}`}>
          <textarea
            ref={inputRef}
            value={text}
            rows={1}
            maxLength={MAX_CHAT_LENGTH}
            placeholder={replyTo ? 'Reply' : 'Message'}
            enterKeyHint="send"
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && replyTo) {
                e.preventDefault()
                setReplyTo(null)
              } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                // Enter sends; Shift+Enter adds a line break
                e.preventDefault()
                void send()
              }
            }}
          />
          <div className="field-tools">
            <button
              type="button"
              className={`icon-btn ${picker === 'emoji' ? 'on' : ''}`}
              onClick={() => togglePicker('emoji')}
              aria-label="Emoji"
              aria-pressed={picker === 'emoji'}
            >
              😀
            </button>
            {gifsEnabled && (
              <button
                type="button"
                className={`icon-btn gif-btn ${picker === 'gif' ? 'on' : ''}`}
                onClick={() => togglePicker('gif')}
                aria-label="GIF"
                aria-pressed={picker === 'gif'}
              >
                GIF
              </button>
            )}
          </div>
        </div>
        <button type="submit" className="send" disabled={!text.trim()} aria-label="Send" title="Send">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.2 15 12 3.4 13.8z" fill="currentColor" />
          </svg>
        </button>
      </form>
    </aside>
  )
}
