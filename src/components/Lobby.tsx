import type { User } from 'firebase/auth'
import { Fragment, useMemo, useState } from 'react'
import { logOut } from '../game/actions'
import { hasUnreadChat } from '../game/chat'
import { decodeAnswer, faceoffBoards, needsMe, otherPlayer } from '../game/logic'
import { go } from '../hooks'
import { useNameOf } from '../profiles'
import type { BoardState, Match, Profile } from '../types'
import { NicknameForm } from './Nickname'
import { Header, HelpButton, Modal, ThemeButton } from './Chrome'

function ago(t: number) {
  const s = (Date.now() - t) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(t).toLocaleDateString()
}

// Face-off took over the Duel name; the original turn-taking duels are retired but can still be finished.
export const MODE_NAMES = { duel: 'Classic duel', team: 'Team', faceoff: 'Duel' } as const

export function describe(m: Match) {
  const mode = MODE_NAMES[m.mode]
  return [mode, `${m.length} letters`, m.boardCount > 1 ? `${m.boardCount} boards` : null, m.hardMode ? 'Hard' : null]
    .filter(Boolean)
    .join(' · ')
}

function MatchCard({ m, me }: { m: Match; me: string }) {
  const opp = otherPlayer(m, me)
  const nameOf = useNameOf(m.profiles)
  const oppName = opp ? nameOf(opp) : 'someone'
  // the mode leads the line below, so the title is just who it's with
  const title = m.status === 'waiting' ? 'Open invite' : m.mode === 'team' ? `with ${oppName}` : `vs ${oppName}`
  const guesses = m.boards.reduce((s, b) => s + b.guesses.length, 0)
  const solved = m.boards.filter((b) => b.solvedBy).length
  const fo = m.mode === 'faceoff' ? faceoffBoards(m, me) : null
  // a finished face-off shows each player's solve count ('—' if unsolved), like the match screen
  const foCount = (b: BoardState | null) => (m.status === 'finished' && !b?.solvedBy ? '—' : String(b?.guesses.length ?? 0))
  const progress =
    m.status === 'cancelled'
      ? 'Never started'
      : fo
        ? `${foCount(fo.mine)} vs ${foCount(fo.theirs)} guesses`
        : m.boardCount > 1
          ? `${solved}/${m.boardCount} solved`
          : guesses
            ? `${guesses} guess${guesses === 1 ? '' : 'es'}`
            : 'No guesses yet'

  // once it's over, show what the words were: green if solved, grey if not
  const answers =
    m.status === 'finished' ? m.boards.filter((b) => b.a).map((b) => ({ word: decodeAnswer(b.a), solved: !!b.solvedBy })) : []

  let pill = { text: '', cls: '' }
  if (m.status === 'waiting') pill = { text: 'Waiting', cls: '' }
  else if (m.status === 'active') {
    if (m.mode === 'team') pill = { text: 'Play', cls: 'go' }
    else if (fo?.theirs && !fo.theirs.a) pill = { text: 'Pick a word', cls: 'go' }
    else pill = needsMe(m, me) ? { text: 'Your turn', cls: 'go' } : { text: 'Waiting', cls: '' }
  } else if (m.status === 'cancelled') pill = { text: m.cancelledBy === m.createdBy ? 'Cancelled' : 'Declined', cls: '' }
  else if (m.result === 'draw') pill = { text: 'Draw', cls: '' }
  else {
    const won = m.mode === 'team' ? m.result === 'won' : m.winner === me
    pill = { text: won ? 'Won' : 'Lost', cls: won ? 'win' : 'loss' }
  }

  return (
    <button className="card" onClick={() => go(`/m/${m.id}`)}>
      <div className="grow">
        <div className="line1">
          {title}
          {answers.length > 0 && (
            <span className="answers">
              {answers.map((a, i) => (
                <span key={i} className={`answer ${a.solved ? 'solved' : 'missed'}`} title={a.solved ? 'Solved' : 'Not solved'}>
                  {a.word}
                </span>
              ))}
            </span>
          )}
          {hasUnreadChat(m, me) && (
            <span className="unread-dot" title="Unread chat">
              💬
            </span>
          )}
        </div>
        <div className="line2">
          {describe(m)} · {progress} · {ago(m.updatedAt)}
        </div>
      </div>
      <span className={`pill ${pill.cls}`}>{pill.text}</span>
    </button>
  )
}

function records(matches: Match[], me: string, nameOf: (uid: string) => string) {
  const by: Record<string, { name: string; tw: number; tl: number; fw: number; fl: number; fd: number }> = {}
  for (const m of matches) {
    if (m.status !== 'finished') continue
    const opp = otherPlayer(m, me)
    if (!opp) continue
    if (m.mode === 'duel') continue // classic duels are retired and no longer counted
    const r = (by[opp] ??= { name: nameOf(opp), tw: 0, tl: 0, fw: 0, fl: 0, fd: 0 })
    if (m.mode === 'faceoff') m.result === 'draw' ? r.fd++ : m.winner === me ? r.fw++ : r.fl++
    else m.result === 'won' ? r.tw++ : r.tl++
  }
  // most-played opponents first
  const games = (r: (typeof by)[string]) => r.tw + r.tl + r.fw + r.fl + r.fd
  return Object.entries(by).sort(([, a], [, b]) => games(b) - games(a))
}

export function Lobby({
  user,
  me: myProfile,
  matches,
  theme,
}: {
  user: User
  me: Profile
  matches: Match[] | null
  theme: { dark: boolean; toggle: () => void }
}) {
  const [renaming, setRenaming] = useState(false)
  const [menu, setMenu] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const me = user.uid
  const list = matches ?? []
  const yourTurn = list.filter((m) => needsMe(m, me))
  const theirTurn = list.filter((m) => m.status === 'active' && !needsMe(m, me))
  const waiting = list.filter((m) => m.status === 'waiting')
  const finished = list.filter((m) => m.status === 'finished' || m.status === 'cancelled')
  // names stored with matches cover the moment before live profiles load
  const stored = useMemo(() => Object.assign({}, ...list.map((m) => m.profiles)), [list])
  const nameOf = useNameOf(stored)
  const recs = records(list, me, (uid) => nameOf(uid))

  const section = (title: string, items: Match[], limit?: number) =>
    items.length > 0 && (
      <div className="section">
        <h2>{title}</h2>
        <div className="list">
          {items.slice(0, limit).map((m) => (
            <MatchCard key={m.id} m={m} me={me} />
          ))}
        </div>
      </div>
    )

  return (
    <div className="screen" onClick={() => menu && setMenu(false)}>
      <Header
        left={<HelpButton />}
        right={
          <>
            <ThemeButton {...theme} />
            <button
              className="icon-btn"
              aria-label="Account"
              onClick={(e) => {
                e.stopPropagation()
                setMenu((o) => !o)
              }}
            >
              {user.photoURL ? <img className="avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : '👤'}
            </button>
          </>
        }
      />
      {menu && (
        <div className="menu" onClick={(e) => e.stopPropagation()}>
          <div className="who">
            Playing as <b>{myProfile.name}</b>
            <br />
            {user.email}
          </div>
          <button
            onClick={() => {
              setMenu(false)
              setRenaming(true)
            }}
          >
            Change nickname
          </button>
          <button onClick={() => logOut()}>Sign out</button>
        </div>
      )}
      {renaming && (
        <Modal onClose={() => setRenaming(false)}>
          <h2>Change nickname</h2>
          <NicknameForm user={user} initial={myProfile.name} cta="Save" onDone={() => setRenaming(false)} />
        </Modal>
      )}
      <div className="page">
        <div className="page-inner">
          <button className="btn block" onClick={() => go('/new')}>
            New match
          </button>

          {matches === null && <div className="empty">Loading your matches…</div>}
          {matches && list.length === 0 && (
            <div className="empty">
              No matches yet. Start one and send the invite link to a friend. After your first match together, you can start new
              ones with them directly.
            </div>
          )}

          {section('Your turn', yourTurn)}
          {section('Waiting on them', theirTurn)}
          {section('Waiting for a friend to join', waiting)}

          {recs.length > 0 && (
            <div className="section">
              <h2>Record</h2>
              <div className="records">
                <span className="rh">Opponent</span>
                <span className="rh">Duel</span>
                <span className="rh">Team</span>
                {recs.map(([uid, r]) => (
                  <Fragment key={uid}>
                    <span className="who">{r.name}</span>
                    <span className="stat">
                      {r.fw + r.fl + r.fd ? (
                        <>
                          <b>
                            {r.fw}–{r.fl}
                          </b>
                          {r.fd > 0 && <span className="drawn"> · {r.fd} drawn</span>}
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                    <span className="stat">
                      {r.tw + r.tl ? (
                        <b>
                          {r.tw}–{r.tl}
                        </b>
                      ) : (
                        '—'
                      )}
                    </span>
                  </Fragment>
                ))}
              </div>
            </div>
          )}

          {section('Finished', finished, showAll ? undefined : 10)}
          {finished.length > 10 && (
            <button className="link-btn" onClick={() => setShowAll((s) => !s)}>
              {showAll ? 'Show fewer' : `Show all ${finished.length}`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
