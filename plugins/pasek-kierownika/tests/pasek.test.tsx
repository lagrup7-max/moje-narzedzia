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
  // B8.4: na przycisku ikona i dane sesji; licznik subagentów na końcu
  const progress = async () => ((await ui.find({ key: 'etap' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  expect(await progress()).toBe('▤ 0 pyt.')

  // narzędzie subagenta odświeża licznik: 2 w pracy (zakończony się nie liczy)
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('▤ 0 pyt. ·2')

  // okienko zgody dla subagenta a1 → „zgoda”
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {}, agent_id: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('▤ 0 pyt. ·2 zgoda')

  // po narzędziu a1 (decyzja zapadła) „zgoda” znika
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
  await zegar.advance(0)
  expect((await progress()).replace(/\s+/g, ' ')).toBe('▤ 0 pyt. ·2')

  // wszyscy skończyli → sam „Progress”
  wPracy = []
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a2' })
  await zegar.advance(0)
  expect(await progress()).toBe('▤ 0 pyt.')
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

test('po Stop przyciski wpisują tekst w pole zamiast milczeć', async ($, on) => {
  // silnik po Stop: command.run odmawia, prompt.submit od pluginu zwraca { drop } bez błędu
  const STOP = 'the session was stopped and nobody has sent input since'
  const zegar = mock.clock(on)
  const wpisane: string[] = []
  const toasty: string[] = []
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.toast', (_, e) => {
    toasty.push(e.text)
    return { value: undefined }
  })
  on('command.list', () => ({ value: [{ name: 'rdzen:end', description: '', source: 'plugin', plugin: 'rdzen' }] }))
  on('command.run', () => {
    throw new Error(STOP)
  })
  on('prompt.submit', (_, e) => (e.origin?.kind === 'plugin' ? { drop: STOP } : { text: e.text }))
  on('prompt.fill', (_, e) => {
    wpisane.push(e.text)
    return { isFilled: true }
  })

  const ui = await $.ui.mount(PASEK)
  await ui.press({ key: 'dzialamy' })
  await zegar.advance(5)
  expect(wpisane).toEqual(['Działamy dalej'])
  // /end: w polu nazwa, którą sesja zna (w chmurze tylko rdzen:end)
  await ui.press({ key: 'end' })
  await zegar.advance(5)
  expect(wpisane).toEqual(['Działamy dalej', '/rdzen:end'])
  expect(toasty.length).toBe(2)
  expect(toasty.every(t => t.includes('naciśnij Enter'))).toBe(true)
  await ui.unmount()
})

test('Progress: Time Machine - sygnał, a bez odpowiedzi po 3 s komenda /timeline (A12)', async ($, on) => {
  const zegar = mock.clock(on)
  const komendy: string[] = []
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'true\n', stderr: '' } }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('command.run', (_, e) => {
    komendy.push(e.command)
    return { text: 'ok' }
  })
  // pierwsze polecenie czyta nagłówek: git rev-parse mówi „w repozytorium”
  await $.prompt.submit({ text: 'start', wait: false, origin: { kind: 'composer' } })
  await zegar.advance(0)
  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  expect((await ui.find({ key: 'timeline' }))?.text ?? '').toContain('Time Machine')
  await ui.press({ key: 'timeline' })
  await zegar.advance(5)
  expect(komendy).toEqual([]) // najpierw tylko sygnał w stanie paska
  await zegar.advance(3100)
  expect(komendy).toEqual(['timeline'])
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

test('Progress: karta subagenta, paragon tury i zgoda z tool.check', async ($, on) => {
  const zegar = mock.clock(on)
  on('agent.list', () => ({ value: [agent('a1', 'running')] }))
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  // „silnik”: reguła przepuszcza git push - hook paska ma ją tylko zapisać, nie zmienić
  on('tool.check', () => ({ decision: 'allow', rule: 'Bash(git push:*)' }))

  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  const tekst = async (key: string) => ((await ui.find({ key }))?.text ?? '').replace(/\s+/g, ' ')

  // subagent a1 uruchamia Bash → karta z narzędziem i stanem „działa”
  await $.tool.call({ tool: 'Bash', command: 'ls -la', agentId: 'a1' })
  await zegar.advance(0)
  expect(await tekst('karta-a1')).toContain('działa')
  expect(await tekst('karta-a1')).toContain('Bash: ls -la')

  // tura głównej sesji z jedną edycją → paragon „1 narz. · 1 edycji”
  await $.turn.start({ text: 'Popraw plik', turnId: 't1' } as never)
  await $.tool.call({ tool: 'Edit', file_path: 'a.txt', old_string: 'a', new_string: 'b' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 4000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await zegar.advance(0)
  expect(await tekst('paragon-0')).toContain('1 narz. · ✎1')
  expect((await tekst('paragon-0')).includes('błąd')).toBe(false)

  // tura bez edycji → bez znaczka (najnowsza na górze: paragon-0)
  await $.turn.start({ text: '<system-reminder>You are operating in a git worktree.</system-reminder>\nTylko pytanie', turnId: 't2' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  await zegar.advance(0)
  expect((await tekst('paragon-0')).includes('✎')).toBe(false)
  // przypomnienie systemowe w tekście polecenia nie trafia do paragonu
  expect(await tekst('paragon-0')).toContain('Tylko pytanie')
  expect((await tekst('paragon-0')).includes('system-reminder')).toBe(false)
  expect(await tekst('paragon-1')).toContain('✎1')

  // decyzja o uprawnieniu: zapisana z regułą, decyzja silnika oddana bez zmian, token zamaskowany
  const v = await $.tool.check({ tool: 'Bash', input: { command: 'git push https://x:ghp_abcdefghijklmnop@github.com' }, tool_use_id: 'u1' } as never)
  expect((v as { decision?: string }).decision).toBe('allow')
  await zegar.advance(0)
  // zgody domyślnie zwinięte: pasek z liczbą, lista po kliknięciu
  expect(await tekst('zgody')).toContain('przepuszczone · ostatnia')
  expect(await ui.find({ key: 'zgoda-0' })).toBeFalsy()
  await ui.press({ key: 'rozwin-z' })
  await zegar.advance(0)
  const z = await tekst('zgoda-0')
  expect(z).toContain('reguła Bash(git push:*)')
  expect(z).toContain('ghp_***')
  expect(z.includes('abcdefghijklmnop')).toBe(false)
  await ui.unmount()
})

test('Progress: następny krok z listy numerowanej w STAN.md', async ($, on) => {
  const zegar = mock.clock(on)
  const toStan = (p: string) => /[\\/]projekt[\\/]docs[\\/]STAN\.md$/.test(p) // silnik zamienia ścieżkę na windowsową
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  on('session.cwd', () => ({ value: '/projekt' }))
  on('fs.exists', (_, e) => ({ value: toStan(e.path) }))
  on('fs.read', (_, e) => (toStan(e.path) ? { value: '**Faza:** test\n\n## Następny krok\n1. **Mody** - strażnik\n2. Faza 2 dalej\n' } : { deny: 'brak pliku' }))

  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  // koniec tury odczytuje STAN.md: pierwszy punkt listy numerowanej, bez gwiazdek pogrubienia
  await $.turn.start({ text: 'x', turnId: 't1' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await zegar.advance(0)
  expect((await ui.find({ type: 'Text', text: /strażnik/ }))?.text).toBe('1. Mody - strażnik')
  expect(await ui.find({ type: 'Text', text: /nie podano/ })).toBeUndefined()
  await ui.unmount()
})

test('Progress: Kontekst i cache, Aktywność plików (zwijane, bez modelu), bez Inne czaty', async ($, on) => {
  const zegar = mock.clock(on)
  const teraz = zegar.now()
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  on('tool.call', () => ({ result: {} }))
  on('session.id', () => ({ value: 'ta' }))
  on('store.get', () => ({ value: [{ sesja: 'inna', projekt: 'projekt-b', ostatni: teraz - 60_000, prompty: 3 }] }))
  on('store.set', () => ({ value: undefined }))

  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  // edycja pliku → lista „Aktywność plików”; koniec tury zapisuje puls sesji w store
  await $.tool.call({ tool: 'Edit', file_path: '/x/a.txt', old_string: 'a', new_string: 'b' } as never)
  await $.turn.start({ text: 'Popraw', turnId: 't1' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await zegar.advance(0)

  // dwie sekcje są, ale zwinięte: treść nie jest rysowana
  expect((await ui.find({ type: 'Text', text: /Kontekst i cache/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Aktywność plików/ }))?.text).toBeDefined()
  // Inne czaty usunięte (użytkownik, 09.12)
  expect(await ui.find({ type: 'Text', text: /Inne czaty/ })).toBeUndefined()

  // Aktywność plików: ostatnio zmieniony plik z licznikiem edycji
  await ui.press({ key: 'rozwin-pliki' })
  await zegar.advance(0)
  expect((await ui.find({ type: 'Text', text: /x\/a\.txt/ }))?.text).toBeDefined()
  expect(await ui.find({ key: 'zmiany' })).toBeUndefined() // 0.3.39: bez przycisku panelu zmian

  // Kontekst i cache (09.12): pasek okna + jedna linia cache, bez „Od restartu”
  await ui.press({ key: 'rozwin-kontekst' })
  await zegar.advance(0)
  expect((await ui.find({ type: 'Text', text: /^Okno$/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^Cache / }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Od restartu/ })).toBeUndefined()
  await ui.unmount()
})

test('/clear bezpieczny tylko po /end, do następnego polecenia (B11)', async ($, on) => {
  const zegar = mock.clock(on)
  on('turn.complete', () => ({ text: 'ok', usage: [] }))
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const ui = await $.ui.mount(PASEK)
  const clear = async () => ((await ui.find({ key: 'wyczysc' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  expect(await clear()).toBe('🗑️')
  expect(await ui.find({ key: 'end-pytanie' })).toBeUndefined() // End? usunięty
  await $.prompt.submit({ text: '/end', wait: false, origin: { kind: 'composer' } })
  await zegar.advance(0)
  expect(await clear()).toBe('🗑️') // /end jeszcze pracuje - nie czyść
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't-end', reason: 'answer' } as never)
  await zegar.advance(0)
  expect(await clear()).toBe('🗑️ bezpiecznie')
  await $.prompt.submit({ text: 'jeszcze jedno', wait: false, origin: { kind: 'composer' } })
  await zegar.advance(0)
  expect(await clear()).toBe('🗑️')
  // 0.3.74: fraza w treści wiadomości działa jak /end
  for (const tekst of ['zrestartowałem i zaktualizowałem, zapisz stan', 'Gotowe. Zrób end', 'ok, wykonaj /end']) {
    await $.prompt.submit({ text: tekst, wait: false, origin: { kind: 'composer' } })
    await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't-f', reason: 'answer' } as never)
    await zegar.advance(0)
    expect(await clear()).toBe('🗑️ bezpiecznie')
  }
  await $.prompt.submit({ text: 'zapisz stanowisko i wyślij do endpointu', wait: false, origin: { kind: 'composer' } })
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't-g', reason: 'answer' } as never)
  await zegar.advance(0)
  expect(await clear()).toBe('🗑️')
  await ui.unmount()
})

test('0.3.75: zapis docs/przekaz.md w turze (samodzielny /end) → /clear bezpieczny', async ($, on) => {
  const zegar = mock.clock(on)
  on('turn.complete', () => ({ text: 'ok', usage: [] }))
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))
  const ui = await $.ui.mount(PASEK)
  const clear = async () => ((await ui.find({ key: 'wyczysc' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  const tura = async (plik: string) => {
    await $.prompt.submit({ text: 'popraw opis', wait: false, origin: { kind: 'composer' } })
    await $.tool.call({ tool: 'Write', file_path: plik, content: 'x' } as never)
    await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't', reason: 'answer' } as never)
    await zegar.advance(0)
    return clear()
  }
  expect(await tura('C:\\Projekt\\docs\\opis.md')).toBe('🗑️')
  expect(await tura('C:\\Projekt\\docs\\przekaz.md')).toBe('🗑️ bezpiecznie')
  expect(await tura('/home/user/repo/docs/przekaz.md')).toBe('🗑️ bezpiecznie')
  await ui.unmount()
})

test('0.3.77: STAN.md → commit → nic po nim = /clear bezpieczny; inaczej nie', async ($, on) => {
  const zegar = mock.clock(on)
  on('turn.complete', () => ({ text: 'ok', usage: [] }))
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))
  const ui = await $.ui.mount(PASEK)
  const clear = async () => ((await ui.find({ key: 'wyczysc' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  const STAN = '/home/user/repo/docs/STAN.md'
  const zapis = (plik: string) => $.tool.call({ tool: 'Edit', file_path: plik, old_string: 'a', new_string: 'b' } as never)
  const polecenie = (command: string) => $.tool.call({ tool: 'Bash', command } as never)
  const tura = async (kroki: Array<() => Promise<unknown>>, isAborted = false) => {
    await $.prompt.submit({ text: '/kierownik:budowa', wait: false, origin: { kind: 'composer' } })
    for (const k of kroki) await k()
    await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted, turnId: 't', reason: 'answer' } as never)
    await zegar.advance(0)
    return clear()
  }
  // pełny koniec etapu: kod, STAN, commit, push, merge
  expect(await tura([() => zapis('/r/src/a.ts'), () => zapis(STAN), () => polecenie('git -C /r commit -F msg.txt'), () => polecenie('git push'), () => polecenie('gh pr merge 7')])).toBe('🗑️ bezpiecznie')
  // STAN bez commita
  expect(await tura([() => zapis(STAN)])).toBe('🗑️')
  // commit bez STAN
  expect(await tura([() => zapis('/r/src/a.ts'), () => polecenie('git commit -m x')])).toBe('🗑️')
  // po commicie dalsza edycja = praca w toku
  expect(await tura([() => zapis(STAN), () => polecenie('git commit -m x'), () => zapis('/r/src/b.ts')])).toBe('🗑️')
  // commit przed zapisem STAN nie liczy się
  expect(await tura([() => polecenie('git commit -m x'), () => zapis(STAN)])).toBe('🗑️')
  // przerwana tura
  expect(await tura([() => zapis(STAN), () => polecenie('git commit -m x')], true)).toBe('🗑️')
  // stan z poprzedniej tury nie przechodzi dalej
  expect(await tura([() => zapis(STAN)])).toBe('🗑️')
  expect(await tura([() => polecenie('git commit -m x')])).toBe('🗑️')
  await ui.unmount()
})

test('Historia tur: pod turą tokeny i koszt po polsku (B10)', async ($, on) => {
  const zegar = mock.clock(on)
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok', usage: [{ input_tokens: 10, output_tokens: 1000, cache_read_input_tokens: 100000, cache_creation_input_tokens: 2000 }] }))
  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  await $.turn.start({ text: 'Policz', turnId: 't1' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await zegar.advance(0)
  const t = ((await ui.find({ key: 'paragon-0' }))?.text ?? '').replace(/\s+/g, ' ')
  expect(t).toContain('odczyt 100k · zapis 2k · wejście 10 · wyjście 1k →')
  expect(t).toMatch(/\d,\d\d \$/)
  expect(t).toContain('cache 98%')
  await ui.unmount()
})

test('Historia tur: komenda jako nazwa, bez znaczników command-message', async ($, on) => {
  const zegar = mock.clock(on)
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok', usage: [{ input_tokens: 1, output_tokens: 1 }] }))
  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  await $.turn.start({ text: '<command-message>rdzen:end</command-message>\n<command-name>/rdzen:end</command-name>\n<command-args>przerwa</command-args>', turnId: 't1' } as never)
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await zegar.advance(0)
  const t = ((await ui.find({ key: 'paragon-0' }))?.text ?? '').replace(/\s+/g, ' ')
  expect(t).toContain('/rdzen:end przerwa')
  expect(t).not.toContain('command-message')
})

test('Keep warm: klik w cache = +1 h, podtrzymanie fork przed wygaśnięciem, zero po poleceniu', async ($, on) => {
  const zegar = mock.clock(on)
  const t0 = zegar.now()
  let forki = 0
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { context: { percent: 10, tokens: 100000, window: 1000000 }, rateLimits: [], startedAt: t0, promptCache: { expiresAt: t0 + 10 * 60_000, ttl: '1h' } } as never }))
  on('model.fork', () => {
    forki++
    return { value: { isAnswered: true, text: 'ok', model: 'claude-opus-5-5', usage: { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 100000, cache_creation_input_tokens: 0 } } } as never
  })
  on('session.measure', (_, e) => e as never)
  on('session.start', (_, e) => e as never)
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('command.register', () => ({ value: undefined }) as never)
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('session.cwd', () => ({ value: '/x' }) as never)
  on('session.id', () => ({ value: 'ta' }) as never)
  on('session.model', () => ({ value: 'claude-opus-5-5' }) as never)
  on('process.hookEnv', () => ({ value: {} }) as never)
  on('prompt.submit', (_, e) => e as never)
  const ui = await $.ui.mount(PASEK)
  await $.session.start({ cwd: '/x' } as never)
  await $.session.measure({ changed: ['promptCache'], promptCache: { expiresAt: t0 + 10 * 60_000, ttl: '1h' } } as never)
  await zegar.advance(0)
  await ui.press({ key: 'cache' })
  await ui.press({ key: 'cache' })
  await zegar.advance(0)
  expect(((await ui.find({ key: 'cache' }))?.text ?? '')).toContain('²')
  // 10 min cache - 1,5 min zapasu → pierwszy fork; potem co godzinę aż do celu (+2 h)
  await zegar.advance(9 * 60_000)
  expect(forki).toBe(1)
  // odliczanie nie cofa się po minutowym odczycie liczników (silnik nie zna forków)
  expect(((await ui.find({ key: 'cache' }))?.text ?? '')).toMatch(/\((59|60) min\)/)
  await zegar.advance(59 * 60_000)
  expect(forki).toBe(2)
  await zegar.advance(59 * 60_000)
  expect(forki).toBe(3) // 8,5 + 67 + 125,5 min: cel t0+130 min
  await zegar.advance(60 * 60_000)
  expect(forki).toBe(3) // cel osiągnięty
  // nowe polecenie kasuje licznik
  await $.prompt.submit({ text: 'dalej' } as never)
  await zegar.advance(0)
  expect(((await ui.find({ key: 'cache' }))?.text ?? '')).not.toContain('²')
  await ui.unmount()
})

test('0.3.82: automatyczne powiadomienie nie gasi „bezpiecznie”, edycja w jego turze gasi', async ($, on) => {
  const zegar = mock.clock(on)
  mock.store(on)
  on('session.cwd', () => ({ value: '/r' }))
  on('session.id', () => ({ value: 's1' }))
  on('turn.complete', () => ({ text: 'ok', usage: [] }))
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))
  const ui = await $.ui.mount(PASEK)
  const clear = async () => ((await ui.find({ key: 'wyczysc' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  const ja = (text: string) => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } })
  const automat = () => $.prompt.submit({ text: '<task-notification>production deploy success</task-notification>', wait: false, origin: { kind: 'task-notification' } })
  const zapis = (plik: string) => $.tool.call({ tool: 'Write', file_path: plik, content: 'x' } as never)
  const koniec = async () => {
    await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't', reason: 'answer' } as never)
    await zegar.advance(0)
    return clear()
  }
  // /end: zapis przekazu i STAN, commit, potem powiadomienie monitora jeszcze w tej turze
  await ja('/end')
  await zapis('/r/docs/STAN.md')
  await zapis('/r/docs/przekaz.md')
  await $.tool.call({ tool: 'Bash', command: 'git commit -m x' } as never)
  await automat()
  expect(await koniec()).toBe('🗑️ bezpiecznie')
  // powiadomienie po turze, bez zmian w plikach
  await automat()
  expect(await koniec()).toBe('🗑️ bezpiecznie')
  // powiadomienie, po którym Claude zmienił plik
  await automat()
  await zapis('/r/src/a.ts')
  expect(await koniec()).toBe('🗑️')
  await ui.unmount()
})

test('0.3.82: ponowny start procesu tej samej sesji zachowuje „bezpiecznie”, inna sesja nie', async ($, on) => {
  const zegar = mock.clock(on)
  mock.store(on)
  let id = 's1'
  on('session.cwd', () => ({ value: '/r' }))
  on('session.id', () => ({ value: id }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: 'ok', usage: [] }))
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const ui = await $.ui.mount(PASEK)
  const clear = async () => ((await ui.find({ key: 'wyczysc' }))?.text ?? '').replace(/\s+/g, ' ').trim()
  const start = async () => { await $.session.start({ cwd: '/r', surface: 'desktop', isInteractive: true }); await zegar.advance(0); return clear() }
  await $.prompt.submit({ text: '/end', wait: false, origin: { kind: 'composer' } })
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't', reason: 'answer' } as never)
  await zegar.advance(0)
  expect(await start()).toBe('🗑️ bezpiecznie')
  id = 's2'
  expect(await start()).toBe('🗑️')
  id = 's1'
  await $.prompt.submit({ text: 'dalej', wait: false, origin: { kind: 'composer' } })
  expect(await start()).toBe('🗑️')
  await ui.unmount()
})

test('0.3.84: karta kosztu - nazwa okresu, pasek bez tekstu w środku, kwoty pod paskiem', async ($, on) => {
  const zegar = mock.clock(on)
  on('agent.list', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('tool.call', () => ({ result: {} }))
  on('session.id', () => ({ value: 'ta' }))
  on('store.get', () => ({ value: [] }))
  on('store.set', () => ({ value: undefined }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/p' } }) as never)
  on('session.cwd', () => ({ value: '/x' }))
  const okres = { modele: { 'claude-opus-5-5': [1_000_000, 0, 0, 100_000] }, sesje: 1, tury: 3 }
  on('process.run', (_, e) =>
    (JSON.stringify(e).includes('tokeny')
      ? { value: { exitCode: 0, stdout: JSON.stringify({ sesja: okres }), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
      : { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }) as never)

  const ui = await $.ui.mount({ plugin: 'pasek-kierownika', surface: 'desktop', component: 'Pane', requestId: 'pasek-kierownika-etap', props: { title: 'Progress', isFocused: true, bodyColumns: 80 } } as never)
  await ui.press({ key: 'rozwin-kontekst' })
  await zegar.advance(0)
  await zegar.advance(0)
  // nazwa okresu to bezpośredni tekst karty (w zagnieżdżonym Boxie aplikacja go nie rysowała)
  expect((await ui.find({ type: 'Text', text: /^Ta sesja$/ }))?.text).toBeDefined()
  // kwoty odcinków pod paskiem, z nazwami
  expect((await ui.find({ type: 'Text', text: /odczyt \d+,\d\d \$/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /wyjście \d+,\d\d \$/ }))?.text).toBeDefined()
  await ui.unmount()
})
