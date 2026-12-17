import { describe, expect, it } from 'vitest'
import { asGif } from './gifs'

describe('GIF messages', () => {
  it('recognises a KLIPY media link, with or without its size', () => {
    const src = 'https://static.klipy.com/ii/f87f46a2c5aeaeed4c68910815f73eaf/84/09/44ftKeij.webp'
    expect(asGif(`${src}#w=220&h=229`)).toEqual({ src, width: 220, height: 229 })
    expect(asGif('https://static2.klipy.com/ii/abc/1/2/x.gif')).toEqual({
      src: 'https://static2.klipy.com/ii/abc/1/2/x.gif',
      width: undefined,
      height: undefined,
    })
  })

  it('leaves everything else as text', () => {
    expect(asGif('look https://static.klipy.com/ii/a/b.gif')).toBeNull()
    expect(asGif('https://evil.example/x.gif')).toBeNull()
    expect(asGif('https://static.klipy.com.evil.example/x.gif')).toBeNull()
    expect(asGif('http://static.klipy.com/ii/a/b.gif')).toBeNull()
    expect(asGif('https://klipy.com/gifs/funny-cat')).toBeNull()
  })
})
