// Testy strażnika jakości: claude plugin test plugins/jakosc (działa na Windows i Linux).
// Hooki testu udają silnik: werdykt core, folder sesji i mały system plików.
// kontrola-repo: dysk D celowo - ścieżki D:/ to dane testowe.
import { describe, expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { chroniony, obejscieHookow } from '../hooks/zasady.ts'

type Werdykt = { decision: 'allow' | 'ask' | 'deny'; reason?: string }
const CWD = 'D:/Claude/projekt'
const ISTNIEJA = new Set(['d:/claude/projekt/eslint.config.js', 'd:/claude/projekt/tsconfig.json', 'd:/claude/projekt/.github/workflows/ci.yml'])

function silnik(on: On, werdykt: Werdykt) {
  on('tool.check', () => werdykt as never)
  on('session.cwd', () => ({ value: CWD }) as never)
  on('fs.stat', (_$, e) => (ISTNIEJA.has(e.path.replace(/\\/g, '/').toLowerCase())
    ? { value: { kind: 'file', size: 1, mtimeMs: 1, isLink: false } }
    : { deny: 'fs.stat failed: ENOENT' }) as never)
}
const sprawdz = async ($: { tool: { check: (a: never) => Promise<unknown> } }, tool: string, input: unknown, dodatki: Record<string, unknown> = {}) =>
  (await $.tool.check({ tool, input, approver: 'person', ...dodatki } as never)) as Werdykt

describe('reguły: obejście hooków gita', () => {
  test('blokuje --no-verify, -n, skróty i core.hooksPath', () => {
    for (const p of [
      'git commit --no-verify -m "x"',
      'git commit -n -m x',
      'git commit -anm "x"',
      'git push origin main --no-verify',
      'git commit --no-verif -m x',
      'git -c core.hooksPath=/dev/null commit -m x',
      'git config core.hooksPath .brak',
      'cd repo && git commit -q --no-verify',
      'C:\\Git\\bin\\git.exe commit -n',
    ]) expect(obejscieHookow(p)).toBeDefined()
  })

  test('przepuszcza zwykłe polecenia i tekst w komunikacie', () => {
    for (const p of [
      'git commit -m "dodaje --no-verify do opisu"',
      'git commit -m x',
      'git commit -mn',
      'git push -n origin main',
      'git log --no-verify',
      'git config --get core.hooksPath',
      'echo tekst > /dev/null',
      'npm test -- -n',
    ]) expect(obejscieHookow(p)).toBeUndefined()
  })
})

describe('reguły: pliki ustawień kontroli', () => {
  test('rozpoznaje pliki kontroli', () => {
    for (const p of ['eslint.config.mjs', 'D:\\x\\tsconfig.app.json', '.github/workflows/ci.yml', 'a/.husky/pre-commit', 'pytest.ini', 'vitest.config.ts'])
      expect(chroniony(p)).toBe(true)
  })
  test('pomija zwykłe pliki', () => {
    for (const p of ['src/app.ts', 'package.json', 'pyproject.toml', 'docs/workflows/a.yml', 'tests/a.test.ts'])
      expect(chroniony(p)).toBe(false)
  })
})

describe('strażnik jakości w silniku', () => {
  test('git --no-verify → deny, także gdy silnik pozwala', async ($, on) => {
    silnik(on, { decision: 'allow' })
    const w = await sprawdz($, 'Bash', { command: 'git commit --no-verify -m x' })
    expect(w.decision).toBe('deny')
    expect(w.reason).toContain('Jakość')
    expect((await sprawdz($, 'PowerShell', { command: 'git commit -n -m x' })).decision).toBe('deny')
  })

  test('zwykłe polecenie → werdykt silnika', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'Bash', { command: 'git commit -m x' })).decision).toBe('allow')
  })

  test('edycja istniejącego pliku kontroli → pytanie; nowy plik → werdykt silnika', async ($, on) => {
    silnik(on, { decision: 'allow' })
    expect((await sprawdz($, 'Edit', { file_path: 'eslint.config.js', old_string: 'a', new_string: 'b' })).decision).toBe('ask')
    expect((await sprawdz($, 'Write', { file_path: 'D:\\Claude\\projekt\\.github\\workflows\\ci.yml', content: 'x' })).decision).toBe('ask')
    expect((await sprawdz($, 'Write', { file_path: 'vitest.config.ts', content: 'x' })).decision).toBe('allow')
    expect((await sprawdz($, 'Edit', { file_path: 'src/app.ts', old_string: 'a', new_string: 'b' })).decision).toBe('allow')
  })

  test('bez człowieka → pytanie z informacją, że nikt nie zatwierdzi', async ($, on) => {
    silnik(on, { decision: 'allow' })
    const w = await sprawdz($, 'Edit', { file_path: 'tsconfig.json', old_string: 'a', new_string: 'b' }, { approver: undefined })
    expect(w.decision).toBe('ask')
    expect(w.reason).toContain('nikt nie może')
  })

  test('deny silnika zostaje deny', async ($, on) => {
    silnik(on, { decision: 'deny' })
    expect((await sprawdz($, 'Edit', { file_path: 'tsconfig.json', old_string: 'a', new_string: 'b' })).decision).toBe('deny')
  })
})
