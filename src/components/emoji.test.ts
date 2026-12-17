import { expect, it } from 'vitest'
import { EMOJI_CATEGORIES } from './emoji'

it('the emoji picker holds only whole emoji', () => {
  for (const c of EMOJI_CATEGORIES) {
    expect(c.emoji.length).toBeGreaterThan(10)
    for (const e of c.emoji) expect(e, `${c.name}: ${JSON.stringify(e)}`).toMatch(/^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\u20e3)+$/u)
  }
})
