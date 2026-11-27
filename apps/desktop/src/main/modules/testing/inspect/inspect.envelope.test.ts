import { describe, expect, it } from 'vitest'
import { availabilityOf, childrenOf, jobOf, rootsOf, screensOf, toolBody } from './inspect.envelope'

const call = (structured: unknown, okFlag = true) => ({
  ok: okFlag,
  output: JSON.stringify(structured),
  text: JSON.stringify(structured),
  structured: null
})

describe('toolBody', () => {
  it('reads structured results and falls back to JSON in the text output', () => {
    const structured = { ok: true, data: { a: 1 } }
    const body = toolBody({ ok: true, output: '', text: '', structured })
    expect(body).toEqual({ kind: 'ok', value: { data: { a: 1 }, job: {} } })
    expect(toolBody(call({ data: { b: 2 }, job: { id: 'j' } }))).toEqual({
      kind: 'ok',
      value: { data: { b: 2 }, job: { id: 'j' } }
    })
  })

  it('turns tool errors into rejected failures with the tool message', () => {
    const failed = toolBody(call({ ok: false, error: { code: 'BUSY', message: 'endpoint busy' } }))
    expect(failed).toMatchObject({ kind: 'rejected', message: 'endpoint busy', code: 'BUSY' })
    const plain = toolBody({ ok: false, output: 'boom', text: '', structured: null })
    expect(plain).toMatchObject({ kind: 'rejected', message: 'boom', code: 'tool_error' })
  })

  it('parses the tool text even when the failure output has the stderr line appended', () => {
    const text = JSON.stringify({ ok: false, error: { code: 'USAGE', message: 'usage: /node' } })
    const failed = toolBody({
      ok: false,
      output: `${text}
[ERROR] {`,
      text,
      structured: null
    })
    expect(failed).toMatchObject({ kind: 'rejected', message: 'usage: /node', code: 'USAGE' })
  })
})

describe('tool fields', () => {
  it('maps a profiler job and its availability', () => {
    const job = { id: 'job-1', state: 'running', status_message: 'capturing', partial: true }
    expect(jobOf(job)).toEqual({
      kind: 'ok',
      value: { id: 'job-1', state: 'running', message: 'capturing', partial: true }
    })
    expect(jobOf({}).kind).toBe('unknown')
    const doctor = { capabilities: [{ kind: 'native.cpu', available: false, reason: 'no dll' }] }
    expect(availabilityOf(doctor)).toEqual({ available: false, reason: 'no dll' })
    expect(availabilityOf({})).toEqual({ available: true, reason: null })
  })

  it('takes the full name of the top JSON UI screen', () => {
    const data = {
      screens: ['hud.hud_screen', 'chat.chat_screen'],
      top_screen: 'chat_screen',
      top_screen_fullname: 'chat.chat_screen'
    }
    expect(screensOf(data)).toEqual({ screens: data.screens, top: 'chat.chat_screen' })
    expect(screensOf({ screens: [] })).toEqual({ screens: [], top: null })
  })

  it('lists detailed children and marks paths that cannot be enumerated', () => {
    const data = {
      children_count: 2,
      truncated: false,
      children: [
        { name: 'a', path: '/r/a', type: 'panel', visible: true, children_count: 3 },
        { name: 'b', path: '/r/b', children_count: null }
      ]
    }
    expect(childrenOf(data)).toEqual({
      nodes: [
        { path: '/r/a', name: 'a', type: 'panel', visible: true, childCount: 3 },
        { path: '/r/b', name: 'b', type: null, visible: null, childCount: null }
      ],
      truncated: false,
      enumerable: true
    })
    const root = { children_count: null, children: [], note: 'not an enumerable parent' }
    expect(childrenOf(root)).toEqual({ nodes: [], truncated: false, enumerable: false })
  })

  it('collects the probed roots of a screen and the mod screens shown on it', () => {
    const screen = 'hud.hud_screen'
    const overview = {
      screen_overviews: [
        {
          screen,
          roots: [
            {
              path: '/v/root_screen_panel',
              ok: true,
              type: 'panel',
              visible: true,
              children_count: 4
            },
            { path: '/v/bg', ok: false }
          ]
        }
      ]
    }
    const modUi = {
      ui_stack: [
        { name: 'main', screen_name: screen, native_component_path: '/main', children_count: 0 },
        { name: 'other', screen_name: 'chat.chat_screen', native_component_path: '/x' }
      ],
      pushed_screens: [
        {
          key: 'k',
          node: { name: 'dup', screen_name: 'hud_screen', native_component_path: '/main' }
        }
      ]
    }
    expect(rootsOf(overview, modUi, screen)).toEqual([
      { path: '/main', name: 'main', type: null, visible: null, childCount: null },
      {
        path: '/v/root_screen_panel',
        name: 'root_screen_panel',
        type: 'panel',
        visible: true,
        childCount: 4
      }
    ])
    expect(rootsOf({}, null, screen)).toEqual([])
  })
})
