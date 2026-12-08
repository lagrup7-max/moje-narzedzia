// Testy paska: claude plugin test plugins/pasek-kierownika (działa na Windows).
// Nic nie stoi pod pluginem: hooki testu udają silnik (lista agentów, narzędzia, komendy, zegar).
import { expect, mock, test } from 'claude-code/testing'

const PASEK = {
  plugin: 'pasek-kierownika',
  surface: 'desktop',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const agent = (id: string, status: string) =>
  ({ id, status, description: 'zadanie', type: 'general-purpose', kind: 'local_agent', taskStatus: 'running', label: 'zadanie' }) as never

test('licznik subagentów przy Progress, „zgoda” przy okienku zgody', async ($, on) => {
  const zegar = mock.clock(on)
  let wPracy = [agent('a1', 'running'), agent('a2', 'pending'), agent('a3', 'completed')]
  on('agent.list', () => ({ value: wPracy }))
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', () => ({ result: {} }))
  on('classic.PermissionRequest', () => ({}))

  const ui = await $.ui.mount(PASEK)
  const progress = async () => (await ui.find({ key: 'etap' }))?.text ?? ''
  expect(await progress()).toBe('Progress')

  // narzędzie subagenta odświeża licznik: 2 w pracy (zakończony się nie liczy)
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('Progress ·2')

  // okienko zgody dla subagenta a1 → „zgoda”
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {}, agent_id: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('Progress ·2 zgoda')

  // po narzędziu a1 (decyzja zapadła) „zgoda” znika
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('Progress ·2')

  // wszyscy skończyli → sam „Progress”
  wPracy = []
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a2' })
  await zegar.advance(0)
  expect(await progress()).toBe('Progress')
  await ui.unmount()
})

test('/end z przycisku rusza dopiero w osobnym wywołaniu zegara', async ($, on) => {
  const zegar = mock.clock(on)
  const komendy: string[] = []
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('command.run', (_, e) => {
    komendy.push(e.command)
    return { text: 'ok' }
  })

  const ui = await $.ui.mount(PASEK)
  await ui.press({ key: 'end' })
  expect(komendy).toEqual([])
  await zegar.advance(5)
  expect(komendy).toEqual(['end'])
  await ui.unmount()
})

test('błąd paska nie zatrzymuje polecenia', async ($, on) => {
  mock.clock(on)
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  // stan paska niedostępny: hook prompt.submit nie może przez to zgubić polecenia
  on('state.set', () => {
    throw new Error('awaria stanu')
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const wynik = await $.prompt.submit({ text: 'Działamy dalej', wait: false, origin: { kind: 'composer' } })
  expect((wynik as { text?: string }).text).toBe('Działamy dalej')
})
