// Testy strażnika kolizji: claude plugin test plugins/straznik-kolizji (działa na Windows).
// Hooki testu udają silnik: werdykt core, zegar, folder domowy, rejestry innych sesji w udawanym folderze.
// Każdy test używa innego pliku i innej „innej sesji”, bo stan modułu (zatwierdzone zmiany) może przetrwać między testami.
// kontrola-repo: dysk D celowo - ścieżki D:\ to dane testowe.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { kolizja, normujSciezke, tytulZPolecenia, type Rejestr } from '../hooks/zasady.ts'

const MIN = 60_000
const TERAZ = 1000 * MIN
const CWD = 'D:\\Claude\\projekt'
type Werdykt = { decision: 'allow' | 'ask' | 'deny'; reason?: string }

const rejestr = (id: string, pliki: Record<string, number>, opcje: { at?: number; koniec?: boolean; tytul?: string } = {}): Rejestr => ({
  id, tytul: opcje.tytul ?? `sesja ${id}`, cwd: CWD, at: opcje.at ?? TERAZ - MIN, koniec: opcje.koniec ?? false,
  pliki: Object.fromEntries(Object.entries(pliki).map(([k, at]) => [k, { sciezka: k, at }])),
})

// Udawany folder rejestrów: nazwa pliku → treść; zapisane = co ta sesja zapisała.
function silnik(on: On, inne: Rejestr[], opcje: { zepsutyDysk?: boolean } = {}) {
  const zegar = mock.clock(on, { now: TERAZ })
  const pliki: Record<string, string> = Object.fromEntries(inne.map(r => [`${r.id}.json`, JSON.stringify(r)]))
  const zapisane: string[] = []
  mock.env(on, { OS: 'Windows_NT', USERPROFILE: 'C:\\Users\\Ja' })
  on('session.id', () => ({ value: 'ja' }))
  on('session.cwd', () => ({ value: CWD }))
  on('store.get', () => ({ value: undefined }))
  on('tool.check', () => ({ decision: 'allow' }) as never)
  on('tool.call', () => ({ result: {} }) as never)
  on('classic.UserPromptSubmit', () => ({}) as never)
  on('fs.list', () => (opcje.zepsutyDysk ? { deny: 'EACCES' } : { value: Object.keys(pliki).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 1, isLink: false })) }) as never)
  on('fs.read', (_$, e) => {
    const nazwa = e.path.replace(/\\/g, '/').split('/').pop() ?? ''
    return (nazwa in pliki ? { value: pliki[nazwa] } : { deny: 'fs.read failed: ENOENT' }) as never
  })
  on('fs.write', (_$, e) => {
    zapisane.push(e.text)
    return { value: undefined } as never
  })
  return { zegar, zapisane }
}

const sprawdz = async ($: { tool: { check: (a: never) => Promise<unknown> } }, plik: string, ktosJest = true) =>
  (await $.tool.check({ tool: 'Edit', input: { file_path: plik, old_string: 'a', new_string: 'b' }, approver: ktosJest ? 'person' : undefined } as never)) as Werdykt
const wykonaj = ($: { tool: { call: (a: never) => Promise<unknown> } }, plik: string) =>
  $.tool.call({ tool: 'Edit', file_path: plik, old_string: 'a', new_string: 'b' } as never)

describe('zasady', () => {
  test('ta sama ścieżka w różnych pisowniach daje jeden klucz', () => {
    const k = normujSciezke('D:\\Claude\\Projekt\\a.txt', '')
    expect(normujSciezke('d:/claude/projekt/a.txt', '')).toBe(k)
    expect(normujSciezke('/d/Claude/projekt/./x/../a.txt', '')).toBe(k)
    expect(normujSciezke('a.txt', 'D:\\Claude\\projekt')).toBe(k)
  })
  test('kolizja: świeża zmiana innej sesji tak, stara nie, zatwierdzona nie', () => {
    const k = 'd:/claude/projekt/a.txt'
    const zatw = new Map<string, number>()
    expect(kolizja(k, [rejestr('x', { [k]: TERAZ - 5 * MIN })], TERAZ, 30, zatw)?.inna.id).toBe('x')
    expect(kolizja(k, [rejestr('x', { [k]: TERAZ - 31 * MIN })], TERAZ, 30, zatw)).toBe(null)
    zatw.set(`${k}|x`, TERAZ - 5 * MIN)
    expect(kolizja(k, [rejestr('x', { [k]: TERAZ - 5 * MIN })], TERAZ, 30, zatw)).toBe(null)
  })
  test('nazwa z polecenia: komenda nie nazywa sesji, z briefu liczy się zadanie', () => {
    expect(tytulZPolecenia('/aktualizuj.')).toBe('')
    expect(tytulZPolecenia('  Popraw   STAN ')).toBe('Popraw STAN')
    expect(tytulZPolecenia('Background (from the session that started this one):\nTo jest test.\n\nTask:\nDopisz linię do pliku.')).toBe('Dopisz linię do pliku.')
    expect(tytulZPolecenia('Background (from the session that started this one):\nbez zadania')).toBe('')
  })
})

describe('strażnik kolizji w silniku', () => {
  test('inna sesja zmieniła plik 5 min temu → pytanie z nazwą sesji i pliku', async ($, on) => {
    silnik(on, [rejestr('s1', { 'd:/claude/projekt/a.txt': TERAZ - 5 * MIN }, { tytul: 'Popraw STAN' })])
    const w = await sprawdz($, 'D:\\Claude\\projekt\\a.txt')
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('Popraw STAN')
    expect(w.reason).toContain('a.txt')
    expect(w.reason).toContain('5 min temu')
  })

  test('pisownia Git Bash i ścieżka względna też trafiają', async ($, on) => {
    silnik(on, [rejestr('s2', { 'd:/claude/projekt/b.txt': TERAZ - MIN })])
    expect((await sprawdz($, '/d/Claude/projekt/b.txt')).decision).toBe('ask')
    expect((await sprawdz($, 'b.txt')).decision).toBe('ask')
  })

  test('po zgodzie (zmiana wykonana) ta sama zmiana tamtej sesji nie pyta drugi raz', async ($, on) => {
    const inna = rejestr('s3', { 'd:/claude/projekt/c.txt': TERAZ - 2 * MIN })
    silnik(on, [inna])
    expect((await sprawdz($, 'D:\\Claude\\projekt\\c.txt')).decision).toBe('ask')
    await wykonaj($, 'D:\\Claude\\projekt\\c.txt')
    expect((await sprawdz($, 'D:\\Claude\\projekt\\c.txt')).decision).toBe('allow')
  })

  test('zamknięta sesja, rejestr bez pulsu > 15 min i stara zmiana → bez pytania', async ($, on) => {
    silnik(on, [
      rejestr('s4', { 'd:/claude/projekt/d.txt': TERAZ - MIN }, { koniec: true }),
      rejestr('s5', { 'd:/claude/projekt/d.txt': TERAZ - 20 * MIN }, { at: TERAZ - 16 * MIN }),
      rejestr('s6', { 'd:/claude/projekt/d.txt': TERAZ - 40 * MIN }),
    ])
    expect((await sprawdz($, 'D:\\Claude\\projekt\\d.txt')).decision).toBe('allow')
  })

  test('nikogo do zapytania (claude -p) → zmiana przechodzi', async ($, on) => {
    silnik(on, [rejestr('s7', { 'd:/claude/projekt/e.txt': TERAZ - MIN })])
    expect((await sprawdz($, 'D:\\Claude\\projekt\\e.txt', false)).decision).toBe('allow')
  })

  test('błąd dysku przy czytaniu rejestrów → zmiana przechodzi', async ($, on) => {
    silnik(on, [rejestr('s8', { 'd:/claude/projekt/f.txt': TERAZ - MIN })], { zepsutyDysk: true })
    expect((await sprawdz($, 'D:\\Claude\\projekt\\f.txt')).decision).toBe('allow')
  })

  test('wykonana zmiana trafia do rejestru tej sesji', async ($, on) => {
    const { zapisane } = silnik(on, [])
    await wykonaj($, 'D:\\Claude\\projekt\\g.txt')
    const ostatni = JSON.parse(zapisane.at(-1) ?? '{}') as Rejestr
    expect(ostatni.id).toBe('ja')
    expect(Object.keys(ostatni.pliki)).toContain('d:/claude/projekt/g.txt')
  })

  test('tytuł sesji od silnika trafia do rejestru jako nazwa tej sesji', async ($, on) => {
    const { zapisane } = silnik(on, [])
    await $.classic.UserPromptSubmit({ prompt: '/aktualizuj', session_title: 'Pozostałe zadania audytu' } as never)
    await wykonaj($, 'D:\\Claude\\projekt\\h.txt')
    const ostatni = JSON.parse(zapisane.at(-1) ?? '{}') as Rejestr
    expect(ostatni.tytul).toBe('Pozostałe zadania audytu')
  })
})
