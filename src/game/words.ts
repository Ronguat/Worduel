import type { WordLength } from '../types'

// Each list loads only when a match with that word length needs it.
const VALID = {
  4: () => import('../words/valid4.txt?raw'),
  5: () => import('../words/valid5.txt?raw'),
  6: () => import('../words/valid6.txt?raw'),
}
const ANSWERS = {
  4: () => import('../words/answers4.txt?raw'),
  5: () => import('../words/answers5.txt?raw'),
  6: () => import('../words/answers6.txt?raw'),
}

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)

const valid: Partial<Record<WordLength, Promise<Set<string>>>> = {}

export function loadValidWords(length: WordLength) {
  return (valid[length] ??= VALID[length]().then((m) => new Set(lines(m.default))))
}

export interface Answer {
  word: string
  weight: number
}

/**
 * An answer list has one word per line, optionally followed by a weight: `saves 0.25` comes up a quarter as often
 * as a plain `apple`. Weights soften words that make for lopsided games (big families of near-identical answers
 * like _A_ES, obscure words) without dropping them.
 */
export function parseAnswers(text: string): Answer[] {
  return lines(text).map((l) => {
    const [word, w] = l.split(/\s+/)
    const weight = w === undefined ? 1 : Number(w)
    return { word, weight: Number.isFinite(weight) && weight > 0 ? weight : 1 }
  })
}

/** Draws `count` different words, each in proportion to its weight. */
export function drawWeighted(list: Answer[], count: number, random = Math.random) {
  const pool = [...list]
  const picked: string[] = []
  while (picked.length < count && pool.length) {
    let r = random() * pool.reduce((s, a) => s + a.weight, 0)
    let i = 0
    while (i < pool.length - 1 && (r -= pool[i].weight) >= 0) i++
    picked.push(pool[i].word)
    pool.splice(i, 1)
  }
  return picked
}

export async function pickAnswers(length: WordLength, count: number) {
  return drawWeighted(parseAnswers((await ANSWERS[length]()).default), count)
}
