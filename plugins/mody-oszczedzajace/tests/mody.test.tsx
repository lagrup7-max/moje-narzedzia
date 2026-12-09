// Testy: claude plugin test plugins/mody-oszczedzajace
import { expect, mock, test } from 'claude-code/testing'

const PASEK = {
  plugin: 'mody-oszczedzajace',
  surface: 'desktop',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

function sklep(on: (...a: never[]) => unknown) {
  const s: Record<string, unknown> = {}
  ;(on as never as (n: string, f: (x: unknown, e: { key: string; value?: unknown }) => unknown) => void)('store.get', (_, e) => ({ value: s[e.key] }))
  ;(on as never as (n: string, f: (x: unknown, e: { key: string; value?: unknown }) => unknown) => void)('store.set', (_, e) => {
    s[e.key] = e.value
    return { value: undefined }
  })
}

test('(a) zrzut w przeglądarce wbudowanej dostaje scale 0.5, zoom i podana skala bez zmian', async ($, on) => {
  sklep(on as never)
  const wejscia: Record<string, unknown>[] = []
  on('tool.call', (_, e) => {
    wejscia.push(e as never)
    return { result: {} } as never
  })
  await $.tool.call({ tool: 'mcp__Claude_Browser__computer', action: 'screenshot' } as never)
  await $.tool.call({ tool: 'mcp__Claude_Browser__computer', action: 'screenshot', scale: 1 } as never)
  await $.tool.call({ tool: 'mcp__claude-in-chrome__computer', action: 'screenshot', tabId: 1 } as never)
  await $.tool.call({ tool: 'mcp__Claude_Browser__computer', action: 'zoom', region: [0, 0, 10, 10] } as never)
  await $.tool.call({ tool: 'mcp__Claude_Browser__browser_batch', actions: [{ name: 'computer', input: { action: 'screenshot' } }, { name: 'navigate', input: { url: 'x' } }] } as never)
  expect(wejscia[0]?.scale).toBe(0.5)
  expect(wejscia[1]?.scale).toBe(1)
  expect(wejscia[2]?.scale).toBe(0.5)
  expect(wejscia[3]?.scale).toBeUndefined()
  const akcje = wejscia[4]?.actions as { input: Record<string, unknown> }[]
  expect(akcje[0]?.input.scale).toBe(0.5)
  expect(akcje[1]?.input.scale).toBeUndefined()
})

test('(d) input-router: duży dokument → notatki Sonnet; kod, mały plik i fragment bez zmian', async ($, on) => {
  sklep(on as never)
  let wywolania = 0
  const duzy = 'linia\n'.repeat(20_000)
  on('tool.call', (_, e) => {
    const p = (e as never as { file_path: string }).file_path
    const content = p.endsWith('maly.md') ? 'krótko' : duzy
    return { result: { type: 'text', file: { filePath: p, content, numLines: 20000, startLine: 1, totalLines: 20000 } } } as never
  })
  on('model.complete', (_, e) => {
    wywolania++
    expect((e as never as { model: string }).model).toBe('claude-sonnet-5-5')
    return { value: { isAnswered: true, text: 'NOTATKI', model: 'claude-sonnet-5-5', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } as never
  })
  on('ui.status', () => ({ value: undefined }) as never)
  const tresc = async (we: Record<string, unknown>) => {
    const r = (await $.tool.call({ tool: 'Read', ...we } as never)) as never as { result: { file: { content: string } } }
    return r.result.file.content
  }
  expect(await tresc({ file_path: '/x/transkrypcja.md' })).toContain('NOTATKI')
  expect(await tresc({ file_path: '/x/transkrypcja.md' })).toContain('[input-router')
  expect(await tresc({ file_path: '/x/kod.ts' })).toBe(duzy)
  expect(await tresc({ file_path: '/x/maly.md' })).toBe('krótko')
  expect(await tresc({ file_path: '/x/transkrypcja.md', offset: 10, limit: 50 })).toBe(duzy)
  expect(await tresc({ file_path: '/x/docs/AUDYT.md' })).toBe(duzy)
  expect(await tresc({ file_path: '/x/strona.html' })).toBe(duzy)
  expect(await tresc({ file_path: '/x/inne.md', agentId: 'a1' })).toBe(duzy)
  expect(wywolania).toBe(1) // drugi odczyt tego samego pliku z pamięci notatek
  // wyłączony mod nie woła modelu
  await $.command.run({ command: 'mody-oszczedzajace', args: 'off router' } as never)
  expect(await tresc({ file_path: '/x/transkrypcja.md' })).toBe(duzy)
  expect(wywolania).toBe(1)
})

test('(e) Reflect: poprawka → pasek z pytaniem; Zapamiętaj wysyła prośbę; zwykłe polecenie nic', async ($, on) => {
  sklep(on as never)
  const wyslane: string[] = []
  on('prompt.submit', (_, e) => {
    wyslane.push((e as never as { text: string }).text)
    return e as never
  })
  const ui = await $.ui.mount(PASEK)
  await $.prompt.submit({ text: 'Zrób listę plików' } as never)
  expect(await ui.find({ key: 'reflect-tak' })).toBeUndefined()
  await $.prompt.submit({ text: 'Nie, zawsze pisz po polsku i bez długich myślników' } as never)
  expect(await ui.find({ key: 'reflect-tak' })).toBeDefined()
  await ui.press({ key: 'reflect-tak' })
  expect(wyslane.at(-1)).toContain('Reflect: moja wcześniejsza poprawka')
  expect(await ui.find({ key: 'reflect-tak' })).toBeUndefined()
  await $.prompt.submit({ text: 'Nigdy nie usuwaj plików bez pytania' } as never)
  await ui.press({ key: 'reflect-nie' })
  expect(await ui.find({ key: 'reflect-tak' })).toBeUndefined()
  await ui.unmount()
})

test('(f) /brain-dump: Sonnet porządkuje, wynik dopisany do docs/INBOX.md', async ($, on) => {
  sklep(on as never)
  mock.clock(on)
  on('ui.status', () => ({ value: undefined }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  const wyslane: string[] = []
  on('prompt.submit', (_, e) => {
    wyslane.push((e as never as { text: string }).text)
    return e as never
  })
  const pliki: Record<string, string> = {}
  on('fs.read', (_, e) => {
    const p = (e as never as { path: string }).path
    if (!(p in pliki)) return { deny: 'ENOENT' } as never
    return { value: pliki[p] } as never
  })
  on('fs.write', (_, e) => {
    const w = e as never as { path: string; text: string }
    pliki[w.path] = w.text
    return { value: undefined } as never
  })
  on('model.complete', () => ({ value: { isAnswered: true, text: '### Zadania\n- [ ] kupić domenę', model: 'claude-sonnet-5-5', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }) as never)
  const r = (await $.command.run({ command: 'brain-dump', args: 'trzeba by kupić domenę chyba' } as never)) as never as { text: string }
  expect(r.text).toContain('docs/INBOX.md')
  const inbox = Object.entries(pliki).find(([k]) => k.endsWith('INBOX.md'))?.[1] ?? ''
  expect(inbox).toContain('kupić domenę')
  expect(inbox).toContain('# INBOX')
  const pusty = (await $.command.run({ command: 'brain-dump', args: '' } as never)) as never as { text: string }
  expect(pusty.text).toContain('Użycie')
  // 0.1.1: długa luźna wiadomość → brain dump sam, wiadomość bez zmian; krótka i kod - nic
  for (const k of Object.keys(pliki)) if (k.endsWith('INBOX.md')) delete pliki[k]
  const dluga = 'No więc myślę, że trzeba by kupić domenę i zrobić stronę dla firmy. '.repeat(30)
  await $.prompt.submit({ text: dluga } as never)
  expect(wyslane.at(-1)).toBe(dluga)
  await new Promise(r => setTimeout(r, 50))
  expect(Object.entries(pliki).find(([k]) => k.endsWith('INBOX.md'))?.[1] ?? '').toContain('kupić domenę')
  for (const k of Object.keys(pliki)) if (k.endsWith('INBOX.md')) delete pliki[k]
  await $.prompt.submit({ text: '```\n' + 'const x = {a: 1};\n'.repeat(200) + '```' } as never)
  await new Promise(r => setTimeout(r, 50))
  expect(Object.keys(pliki).some(k => k.endsWith('INBOX.md'))).toBe(false)
})

test('(e) Reflect 0.1.1: poprawka w środku zdania też wywołuje pasek', async ($, on) => {
  sklep(on as never)
  on('prompt.submit', (_, e) => e as never)
  const ui = await $.ui.mount(PASEK)
  await $.prompt.submit({ text: 'Zrób tak, żeby nie było tej obwódki, ma być taki sam guzik jak progress' } as never)
  expect(await ui.find({ key: 'reflect-tak' })).toBeDefined()
  await ui.unmount()
})

test('(g) Uporządkuj: długa wiadomość → pytanie; tak = Sonnet + doprecyzowanie, wynik w polu; nie = bez zmian', async ($, on) => {
  sklep(on as never)
  mock.clock(on)
  on('ui.status', () => ({ value: undefined }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  on('fs.read', () => ({ deny: 'ENOENT' }) as never)
  on('fs.write', () => ({ value: undefined }) as never)
  const wyslane: string[] = []
  on('prompt.submit', (_, e) => {
    wyslane.push((e as never as { text: string }).text)
    return e as never
  })
  const pole: string[] = []
  on('prompt.fill', (_, e) => {
    pole.push((e as never as { text: string }).text)
    return { isFilled: true, text: '', cursor: 0 } as never
  })
  const odpowiedzi = ['Uporządkuj', 'Firmowa', 'Wyślij jak jest']
  const pytania: string[] = []
  on('tool.call', { tool: 'AskUserQuestion' } as never, (_, e) => {
    const q = (e as never as { questions: { question: string }[] }).questions[0]?.question ?? ''
    pytania.push(q)
    return { result: { questions: [], answers: { [q]: odpowiedzi.shift() } } } as never
  })
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"wiadomosc": "Cel: strona firmy.", "pytania": [{"pytanie": "Jaka strona", "opcje": ["Firmowa", "Prywatna"]}]}', model: 'claude-sonnet-5-5', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }) as never)
  const dluga = 'No więc myślę, że trzeba by kupić domenę i zrobić stronę dla firmy. '.repeat(30)
  await $.prompt.submit({ text: dluga } as never)
  expect(wyslane.length).toBe(0)
  expect(pole.at(-1)).toContain('Cel: strona firmy.')
  expect(pole.at(-1)).toContain('Jaka strona → Firmowa')
  // wysłanie uporządkowanej wiadomości nie pyta drugi raz
  const n = pytania.length
  await $.prompt.submit({ text: pole.at(-1) as string } as never)
  expect(pytania.length).toBe(n)
  // „Wyślij jak jest” = wiadomość bez zmian
  await $.prompt.submit({ text: dluga } as never)
  expect(wyslane.at(-1)).toBe(dluga)
  // krótka wiadomość: bez pytania
  const m = pytania.length
  await $.prompt.submit({ text: 'krótko' } as never)
  expect(pytania.length).toBe(m)
})
