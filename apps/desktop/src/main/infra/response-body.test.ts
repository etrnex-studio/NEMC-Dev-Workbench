import { describe, expect, it } from 'vitest'
import { readCapped } from './response-body'

const stream = (parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(new TextEncoder().encode(p))
      controller.close()
    }
  })

describe('readCapped', () => {
  it('reads the whole body within the limit', async () => {
    const body = await readCapped(new Response(stream(['ab', 'cd'])), 10)
    expect(new TextDecoder().decode(body ?? new Uint8Array())).toBe('abcd')
  })

  it('stops when the body or its declared length exceeds the limit', async () => {
    expect(await readCapped(new Response(stream(['abc', 'def'])), 5)).toBeNull()
    const declared = new Response('abcdef', { headers: { 'content-length': '6' } })
    expect(await readCapped(declared, 5)).toBeNull()
  })
})
