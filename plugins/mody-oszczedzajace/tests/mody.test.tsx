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
  // 0.3.1: próg 1000 znaków - ~1100 pyta, ~970 nie
  const dluga = 'No więc myślę, że trzeba by kupić domenę i zrobić stronę dla firmy. '.repeat(16)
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
  await $.prompt.submit({ text: 'No więc myślę, że trzeba by kupić domenę i zrobić stronę dla firmy. '.repeat(14) } as never)
  expect(pytania.length).toBe(m)
  // 0.3.2: dyktowany tekst przychodzi jako wklejka - też pyta; wklejony kod nie
  odpowiedzi.push('Wyślij jak jest')
  await $.prompt.submit({ text: `\n\n<pasted_content id="a1">\n${dluga}\n</pasted_content id="a1">` } as never)
  expect(pytania.length).toBe(m + 1)
  await $.prompt.submit({ text: `<pasted_content id="a2">\n${'const x = {a: 1};\n'.repeat(80)}</pasted_content id="a2">` } as never)
  expect(pytania.length).toBe(m + 1)
  // 0.4.3: wiadomość nie od użytkownika (powiadomienie zadania, inna sesja) - bez pytania
  await $.prompt.submit({ text: dluga, origin: { kind: 'task-notification' } } as never)
  await $.prompt.submit({ text: dluga, origin: { kind: 'peer' } } as never)
  expect(pytania.length).toBe(m + 1)
})

// ---------- (h) wyniki ----------
const DLUGI_LOG = [
  '> npm install',
  ...Array.from({ length: 200 }, (_, i) => `added package-${i}@1.0.${i} from registry https://registry.npmjs.org/package-${i}`),
  'npm WARN deprecated stary-pakiet@0.1.0: nie używaj',
  ...Array.from({ length: 200 }, (_, i) => `fetch package-x${i}@2.0.${i} ok`),
  'added 400 packages in 12s',
  'found 0 vulnerabilities',
].join('\n')

function polecenia(on: (...a: never[]) => unknown, stdout: string, blad = false) {
  ;(on as never as (n: string, f: (x: unknown, e: Record<string, unknown>) => unknown) => void)('tool.call', (_, e) => {
    if (blad) return { isError: true, result: 'Exit code 1', text: `Exit code 1\n${stdout}` }
    if (String(e.tool).includes('pelny_wynik')) return { deny: 'tool.run nie odpowiedział' }
    return { result: { stdout, stderr: '', interrupted: false } }
  })
}
// start sesji: rejestruje narzędzie pelny_wynik (bez niego wyniki nie skraca)
async function start($: { session: { start: (x: never) => Promise<unknown> } }, on: (...a: never[]) => unknown, narzedzie = true) {
  const o = on as never as (n: string, f: (x: unknown, e: Record<string, unknown>) => unknown) => void
  o('command.register', () => ({ value: { command: 'mody-oszczedzajace' } }))
  o('tool.register', () => (narzedzie ? { value: { tool: 'mcp__mody-oszczedzajace__pelny_wynik' } } : { deny: 'zablokowane regułą' }))
  o('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
}
const wynikBash = async ($: { tool: { call: (x: never) => Promise<unknown> } }, command: string, tool = 'Bash') =>
  ((await $.tool.call({ tool, command } as never)) as { result: { stdout: string } }).result.stdout

test('(h) wyniki: długi log instalacji → początek, ostrzeżenie, podsumowanie, koniec; całość przez pelny_wynik', async ($, on) => {
  sklep(on as never)
  on('ui.status', () => ({ value: undefined }) as never)
  polecenia(on as never, DLUGI_LOG)
  await start($ as never, on as never)
  const krotki = await wynikBash($ as never, 'npm install')
  expect(krotki.length < DLUGI_LOG.length * 0.5).toBe(true)
  expect(krotki).toContain('> npm install')
  expect(krotki).toContain('npm WARN deprecated stary-pakiet')
  expect(krotki).toContain('added 400 packages in 12s')
  expect(krotki).toContain('found 0 vulnerabilities')
  expect(krotki).toContain('[wyniki: pominięto linie')
  expect(krotki).toContain('pelny_wynik z id=1')
  // PowerShell tak samo
  expect(await wynikBash($ as never, 'npm install', 'PowerShell')).toContain('pelny_wynik z id=2')
  const pelny = (await $.tool.call({ tool: 'mcp__mody-oszczedzajace__pelny_wynik', id: 1, od: 1, do: 3 } as never)) as { content?: { text: string }[]; result?: unknown; deny?: string }
  // silnik przyjmuje w result tylko tekst, listę albo nic (10.12: obiekt { text } dawał błąd na żywo)
  expect(typeof pelny.result).toBe('string')
  const tekst = pelny.content?.[0]?.text ?? String(pelny.result ?? pelny.deny)
  expect(tekst).toContain('Linie 1-3 z 404')
  expect(tekst).toContain('added package-1@1.0.1')
})

test('(h) wyniki: nie skraca - błąd polecenia, odczyt pliku, grep, git diff, head, krótki wynik, gęste błędy, wyłączony mod', async ($, on) => {
  sklep(on as never)
  on('ui.status', () => ({ value: undefined }) as never)
  polecenia(on as never, DLUGI_LOG)
  await start($ as never, on as never)
  for (const k of ['cat package-lock.json', 'grep -rn foo .', 'git -C ../repo diff', 'npm ls | head -n 500', 'Get-Content log.txt', 'gh api repos/x/y', 'npm ls --json', 'Get-ChildItem | Select-Object -First 300', 'ls -la', 'Get-ChildItem -Recurse', 'robocopy a b /L /E | Out-String; dir /s', 'find . -name *.ts']) {
    expect(await wynikBash($ as never, k)).toBe(DLUGI_LOG)
  }
  await $.command.run({ command: 'mody-oszczedzajace', args: 'off wyniki' } as never)
  expect(await wynikBash($ as never, 'npm install')).toBe(DLUGI_LOG)
})

test('(h) wyniki: polecenie zakończone błędem i wynik z gęstymi błędami - bez zmian', async ($, on) => {
  sklep(on as never)
  on('ui.status', () => ({ value: undefined }) as never)
  polecenia(on as never, DLUGI_LOG, true)
  const r = (await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)) as { isError?: boolean; text?: string }
  expect(r.isError).toBe(true)
  expect(r.text).toContain('found 0 vulnerabilities')
})

test('(h) wyniki: gęste błędy, mały wynik', async ($, on) => {
  sklep(on as never)
  on('ui.status', () => ({ value: undefined }) as never)
  const bledy = Array.from({ length: 150 }, (_, i) => (i % 5 === 0 ? `src/a${i}.ts(3,1): error TS2304: Cannot find name` : `  kontekst linii ${i} z dodatkowym opisem, żeby było długo`)).join('\n')
  polecenia(on as never, bledy)
  await start($ as never, on as never)
  expect(await wynikBash($ as never, 'npx tsc -p .')).toBe(bledy)
})

// ---------- (i) odczyty ----------
function pliki(on: (...a: never[]) => unknown, stan: { tresc: string; mtime: number }, wiadomosci: unknown[]) {
  const o = on as never as (n: string, f: (x: unknown, e: Record<string, unknown>) => unknown) => void
  o('fs.stat', () => ({ value: { kind: 'file', size: stan.tresc.length, mtimeMs: stan.mtime, isLink: false } }))
  o('fs.read', () => ({ value: stan.tresc }))
  o('session.messages', () => ({ value: wiadomosci }))
  o('ui.status', () => ({ value: undefined }))
}

test('(i) odczyty: drugi odczyt niezmienionego pliku → krótka informacja; trzeci pełny; zmiana, fragment, edycja, subagent, compact - normalnie', async ($, on) => {
  sklep(on as never)
  const stan = { tresc: 'const x = 1 // kod\n'.repeat(300), mtime: 1000 }
  const wiadomosci: unknown[] = []
  pliki(on as never, stan, wiadomosci)
  let n = 0
  on('tool.call', (_, e) => {
    const we = e as never as { file_path: string; tool_use_id?: string; tool: string }
    if (we.tool !== 'Read') return { result: {} } as never
    n++
    // to, co model zobaczył, ląduje w rozmowie jako tool_result
    wiadomosci.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: we.tool_use_id, content: stan.tresc }] })
    return { result: { type: 'text', file: { filePath: we.file_path, content: stan.tresc, numLines: 300, startLine: 1, totalLines: 300 } } } as never
  })
  const czytaj = async (we: Record<string, unknown>) =>
    ((await $.tool.call({ tool: 'Read', ...we } as never)) as { result: { file: { content: string } } }).result.file.content
  const P = 'E:\\x\\kod.ts'
  expect(await czytaj({ file_path: P, tool_use_id: 't1' })).toBe(stan.tresc)
  const drugi = await czytaj({ file_path: 'e:/x/kod.ts', tool_use_id: 't2' })
  expect(drugi).toContain('[odczyty:')
  expect(n).toBe(1)
  // wyjście awaryjne: kolejny odczyt zawsze pełny
  expect(await czytaj({ file_path: P, tool_use_id: 't3' })).toBe(stan.tresc)
  // fragment (offset/limit) zawsze normalnie
  expect(await czytaj({ file_path: P, offset: 10, limit: 5, tool_use_id: 't4' })).toBe(stan.tresc)
  // znów w pamięci po pełnym odczycie t3 → informacja
  expect(await czytaj({ file_path: P, tool_use_id: 't5' })).toContain('[odczyty:')
  await czytaj({ file_path: P, tool_use_id: 't6' })
  // zmieniony plik → pełna treść
  stan.tresc = stan.tresc + 'const y = 2\n'
  stan.mtime = 2000
  expect(await czytaj({ file_path: P, tool_use_id: 't7' })).toBe(stan.tresc)
  // Edit czyści wpis → kolejny odczyt pełny
  await $.tool.call({ tool: 'Edit', file_path: P, old_string: 'a', new_string: 'b' } as never)
  expect(await czytaj({ file_path: P, tool_use_id: 't8' })).toBe(stan.tresc)
  // subagent czyta normalnie
  expect(await czytaj({ file_path: P, tool_use_id: 't9', agentId: 'a1' })).toBe(stan.tresc)
  // treść zniknęła z rozmowy (kompaktowanie, czyszczenie starych wyników) → pełna treść
  wiadomosci.length = 0
  expect(await czytaj({ file_path: P, tool_use_id: 't10' })).toBe(stan.tresc)
  // wyłączony mod
  await $.command.run({ command: 'mody-oszczedzajace', args: 'off odczyty' } as never)
  expect(await czytaj({ file_path: P, tool_use_id: 't11' })).toBe(stan.tresc)
})

test('(i) odczyty: mały plik i ucięty odczyt nie trafiają do pamięci', async ($, on) => {
  sklep(on as never)
  const stan = { tresc: 'krótki plik\n', mtime: 1 }
  const wiadomosci: unknown[] = []
  pliki(on as never, stan, wiadomosci)
  on('tool.call', (_, e) => {
    const we = e as never as { file_path: string; tool_use_id?: string }
    wiadomosci.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: we.tool_use_id, content: stan.tresc }] })
    const ucięty = we.file_path.endsWith('duzy.ts')
    return { result: { type: 'text', file: { filePath: we.file_path, content: ucięty ? 'x'.repeat(5000) : stan.tresc, numLines: ucięty ? 100 : 1, startLine: 1, totalLines: ucięty ? 900 : 1 } } } as never
  })
  const czytaj = async (we: Record<string, unknown>) =>
    ((await $.tool.call({ tool: 'Read', ...we } as never)) as { result: { file: { content: string } } }).result.file.content
  await czytaj({ file_path: '/x/maly.ts', tool_use_id: 'a' })
  expect(await czytaj({ file_path: '/x/maly.ts', tool_use_id: 'b' })).toBe(stan.tresc)
  await czytaj({ file_path: '/x/duzy.ts', tool_use_id: 'c' })
  expect(await czytaj({ file_path: '/x/duzy.ts', tool_use_id: 'd' })).toBe('x'.repeat(5000))
})

test('(i) odczyty: /compact czyści pamięć - kolejny odczyt pełny (/clear: ten sam kod w session.load)', async ($, on) => {
  sklep(on as never)
  const stan = { tresc: 'tekst pliku do czytania\n'.repeat(200), mtime: 5 }
  const wiadomosci: unknown[] = []
  pliki(on as never, stan, wiadomosci)
  on('tool.call', (_, e) => {
    const we = e as never as { file_path: string; tool_use_id?: string }
    wiadomosci.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: we.tool_use_id, content: stan.tresc }] })
    return { result: { type: 'text', file: { filePath: we.file_path, content: stan.tresc, numLines: 200, startLine: 1, totalLines: 200 } } } as never
  })
  on('session.compact', (_, e) => ({ messages: (e as never as { messages: unknown[] }).messages }) as never)
  const czytaj = async (id: string) =>
    ((await $.tool.call({ tool: 'Read', file_path: '/x/a.ts', tool_use_id: id } as never)) as { result: { file: { content: string } } }).result.file.content
  await czytaj('1')
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'streszczenie', toolUses: [] }] } as never)
  expect(await czytaj('2')).toBe(stan.tresc)
  expect(await czytaj('3')).toContain('[odczyty:') // bez czyszczenia - pamięć działa
})

test('(h) wyniki: narzędzie pelny_wynik niezarejestrowane → bez skracania (brak drogi do całości)', async ($, on) => {
  sklep(on as never)
  on('ui.status', () => ({ value: undefined }) as never)
  polecenia(on as never, DLUGI_LOG)
  await start($ as never, on as never, false)
  expect(await wynikBash($ as never, 'npm install')).toBe(DLUGI_LOG)
})
