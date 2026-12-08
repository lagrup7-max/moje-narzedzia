// Testy strażnika D: claude plugin test plugins/straznik-d (działa na Windows).
// Hooki testu udają silnik: werdykt core, system, folder domowy, folder sesji i mały system plików.
// Nie sprawdzają, czy prawdziwy junction Windows daje isLink/realPath - to test na żywo.
// kontrola-repo: dysk D celowo - ścieżki D:\ to dane testowe.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { normalizuj, podSciezka, usuniecia } from '../hooks/zasady.ts'

const DOM = 'C:\\Users\\Sebastian-ASUS'
const CWD = 'D:\\Claude\\projekt'
type Werdykt = { decision: 'allow' | 'ask' | 'deny'; reason?: string; rule?: string }
type Wpis = { isLink?: boolean; realPath?: string }

// Udawany dysk: klucz = ścieżka małymi literami; brak klucza = ENOENT. realPath domyślnie = ścieżka jak podana
// (najgorszy przypadek: silnik nie rozwija nazw 8.3).
const DYSK: Record<string, Wpis> = {
  'c:\\': {}, 'c:\\users': {}, 'c:\\users\\sebastian-asus': {}, 'c:\\users\\sebast~1': {},
  'c:\\users\\sebastian-asus\\.claude': {}, 'c:\\users\\sebast~1\\.claude': {}, 'c:\\users\\sebastian-asus\\.claude\\projects': {},
  'c:\\users\\sebastian-asus\\desktop': {}, 'c:\\windows': {},
  'c:\\users\\sebast~1\\appdata': {}, 'c:\\users\\sebast~1\\appdata\\local': {}, 'c:\\users\\sebast~1\\appdata\\local\\temp': {},
  'c:\\users\\sebastian-asus\\.agent-browser': { isLink: true, realPath: 'D:\\Programy\\agent-browser' },
  'c:\\users\\sebastian-asus\\documents': {},
  'c:\\users\\sebastian-asus\\documents\\codex': { isLink: true, realPath: 'D:\\Claude\\Claude-Code\\PROJEKTY\\Drafts\\codex' },
  'd:\\': {}, 'd:\\claude': {}, 'd:\\claude\\projekt': {}, 'd:\\claude\\_robocze': {}, 'd:\\claude\\_robocze\\tmp': {},
  'd:\\link-na-c': { isLink: true, realPath: 'C:\\Temp\\cel' },
  'd:\\inny-link': { isLink: true, realPath: 'D:\\gdzies' },
}
const klucz = (p: string) => {
  const k = p.replace(/\//g, '\\').toLowerCase()
  return /^[a-z]:\\$/.test(k) ? k : k.replace(/\\+$/, '')
}

function silnik(on: On, werdykt: Werdykt, opcje: { linux?: boolean; zepsutyCwd?: boolean } = {}) {
  on('tool.check', () => werdykt as never)
  mock.env(on, opcje.linux ? { HOME: '/home/user' } : { OS: 'Windows_NT', USERPROFILE: DOM })
  on('session.cwd', () => (opcje.zepsutyCwd ? { deny: 'brak folderu' } : { value: CWD }) as never)
  on('fs.stat', (_$, e) => {
    const w = DYSK[klucz(e.path)]
    if (!w) return { deny: `fs.stat failed: ENOENT` } as never
    return { value: { kind: 'dir', size: 0, mtimeMs: 1, isLink: w.isLink === true, ...(e.resolve ? { realPath: w.realPath ?? e.path } : {}) } } as never
  })
}

const sprawdz = async ($: { tool: { check: (a: never) => Promise<unknown> } }, tool: string, input: unknown, dodatki: Record<string, unknown> = {}) =>
  (await $.tool.check({ tool, input, approver: 'person', ...dodatki } as never)) as Werdykt
const zapis = (file_path: string) => ({ file_path, content: 'x' })

describe('strażnik D: zapis plików', () => {
  test('zapis na C → pytanie z powodem', async ($, on) => {
    silnik(on, { decision: 'allow' })
    const w = await sprawdz($, 'Write', zapis('C:\\Users\\Sebastian-ASUS\\Desktop\\a.txt'))
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('poza dyskiem D')
  })

  test('zapis na D (także w nowym folderze) i ścieżka względna → werdykt silnika', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'Write', zapis('D:\\Claude\\projekt\\nowy\\folder\\a.txt'))).decision).toBe('allow')
    expect((await sprawdz($, 'Edit', { file_path: 'notatki.md', old_string: 'a', new_string: 'b' })).decision).toBe('allow')
  })

  test('foldery narzędzi: wielkość liter, ukośniki, nazwa 8.3', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'Write', zapis('c:/users/SEBASTIAN-asus/.Claude/projects/x.md'))).decision).toBe('allow')
    expect((await sprawdz($, 'Write', zapis('C:\\Users\\SEBAST~1\\.claude\\plans\\p.md'))).decision).toBe('allow')
    expect((await sprawdz($, 'Write', zapis('~/.codex/config.toml'))).decision).toBe('allow')
  })

  test('podobna nazwa, wyjście przez .., Git Bash, scratchpad → pytanie', async ($, on) => {
    silnik(on, { decision: 'allow' })
    for (const p of [
      'C:\\Users\\Sebastian-ASUS\\.claudeX\\a',
      'C:\\Users\\Sebastian-ASUS\\.claude\\..\\Desktop\\a',
      '/c/Windows/a.txt',
      'C:\\Users\\SEBAST~1\\AppData\\Local\\Temp\\claude\\s\\1\\scratchpad\\x.md',
      '\\\\serwer\\udzial\\a.txt',
    ]) {
      expect((await sprawdz($, 'Write', zapis(p))).decision).toBe('ask')
    }
  })

  test('NotebookEdit czyta notebook_path', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'NotebookEdit', { notebook_path: 'C:\\Users\\Sebastian-ASUS\\Desktop\\n.ipynb', new_source: '' })).decision).toBe('ask')
  })

  test('junction: C, który ląduje na D, przechodzi; D, który ląduje na C, pyta', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'Write', zapis('C:\\Users\\Sebastian-ASUS\\.agent-browser\\cfg.json'))).decision).toBe('allow')
    const w = await sprawdz($, 'Write', zapis('D:\\link-na-c\\x.txt'))
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('C:\\Temp\\cel\\x.txt')
  })

  test('odmowa silnika zostaje, pytanie z reguły na D zostaje', async ($, on) => {
    silnik(on, { decision: 'deny', reason: 'reguła deny' })
    expect((await sprawdz($, 'Write', zapis('C:\\Windows\\a'))).decision).toBe('deny')
  })

  test('pytanie silnika o zapis na D zostaje jego pytaniem', async ($, on) => {
    silnik(on, { decision: 'ask', reason: 'tryb domyślny', rule: 'Write(D:\\**)' })
    const w = await sprawdz($, 'Write', zapis('D:\\Claude\\a.txt'))
    expect(w.decision).toBe('ask')
    expect(w.reason).toBe('tryb domyślny')
  })

  test('Linux / chmura → bez zmian', async ($, on) => {
    silnik(on, { decision: 'allow' }, { linux: true })
    expect((await sprawdz($, 'Write', zapis('/home/user/repo/a.txt'))).decision).toBe('allow')
  })

  test('nikt nie może zatwierdzić → powód mówi o odrzuceniu', async ($, on) => {
    silnik(on, { decision: 'allow' })
    const w = await sprawdz($, 'Write', zapis('C:\\Windows\\a'), { approver: undefined })
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('nikt nie może')
  })

  test('błąd sprawdzenia: zapis → pytanie, odczyt → bez zmian', async ($, on) => {
    silnik(on, { decision: 'allow' }, { zepsutyCwd: true })
    const w = await sprawdz($, 'Write', zapis('D:\\Claude\\a.txt'))
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('nie mógł sprawdzić')
    expect((await sprawdz($, 'Read', { file_path: 'C:\\Windows\\a' })).decision).toBe('allow')
  })
})

describe('strażnik D: usuwanie junctionów', () => {
  test('Remove-Item -Recurse na junctionie i rm -rf w Bash → pytanie', async ($, on) => {
    silnik(on, { decision: 'allow' })
    for (const [tool, command] of [
      ['PowerShell', 'Remove-Item -Recurse -Force "$env:USERPROFILE\\.agent-browser"'],
      ['PowerShell', 'Remove-Item ~\\Documents -Recurse'],
      ['PowerShell', 'Remove-Item -Recurse ~\\Documents\\*'],
      ['Bash', 'rm -rf ~/.agent-browser'],
      ['PowerShell', 'Remove-Item -Recurse D:\\inny-link'],
      ['PowerShell', 'cmd /c "rmdir /s /q C:\\Users\\Sebastian-ASUS\\Documents\\Codex"'],
    ]) {
      expect((await sprawdz($, tool!, { command })).decision).toBe('ask')
    }
  })

  test('bezpieczne: cmd /c rmdir na linku, usuwanie zwykłego folderu, polecenia bez usuwania', async ($, on) => {
    silnik(on, { decision: 'allow' })
    for (const [tool, command] of [
      ['PowerShell', 'cmd /c rmdir "C:\\Users\\Sebastian-ASUS\\.agent-browser"'],
      ['PowerShell', 'Remove-Item -Recurse D:\\Claude\\_robocze\\tmp'],
      ['PowerShell', 'Remove-Item D:\\inny-link'],
      ['Bash', 'git status && ls -la ~/.agent-browser'],
      ['Bash', 'echo "rm -rf ~/.agent-browser"'],
    ]) {
      expect((await sprawdz($, tool!, { command })).decision).toBe('allow')
    }
  })
})

describe('strażnik D: reguły', () => {
  test('normalizuj', () => {
    expect(normalizuj('a\\..\\b.txt', DOM, CWD)).toBe('D:\\Claude\\projekt\\b.txt')
    expect(normalizuj('\\\\?\\C:\\x\\y', DOM, CWD)).toBe('C:\\x\\y')
    expect(normalizuj('\\tmp\\x', DOM, CWD)).toBe('D:\\tmp\\x')
    expect(normalizuj('D:plik', DOM, CWD)).toBe(undefined)
    expect(normalizuj('%USERPROFILE%\\.claude', DOM, CWD)).toBe('C:\\Users\\Sebastian-ASUS\\.claude')
  })

  test('podSciezka z nazwą 8.3', () => {
    expect(podSciezka('C:\\Users\\SEBAST~1\\.claude\\x', 'C:\\Users\\Sebastian-ASUS\\.claude')).toBe(true)
    expect(podSciezka('C:\\Users\\INNY~1\\.claude\\x', 'C:\\Users\\Sebastian-ASUS\\.claude')).toBe(false)
    expect(podSciezka('C:\\Users\\Sebastian-ASUS\\.claude-kopia', 'C:\\Users\\Sebastian-ASUS\\.claude')).toBe(false)
  })

  test('usuniecia: tylko z flagą rekursji, cudzysłowy, cmd /c', () => {
    expect(usuniecia('Remove-Item -Recurse -Force "C:\\a b" ; echo ok')).toEqual(['C:\\a b'])
    expect(usuniecia('rm -fr x && rm y')).toEqual(['x'])
    expect(usuniecia('Remove-Item x')).toEqual([])
    expect(usuniecia('cmd /c rmdir "C:\\link"')).toEqual([])
    expect(usuniecia('rd /s /q C:\\x')).toEqual(['C:\\x'])
    expect(usuniecia('git commit -m "rm -rf ~"')).toEqual([])
  })
})
