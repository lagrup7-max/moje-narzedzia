// Strażnik jakości - czyste reguły (bez $), testowane w tests/jakosc.test.ts.
// Wzór: ECC (affaan-m/ecc, MIT) - config-protection i block-no-verify; tu własna, krótsza wersja.
// Cel: agent nie „zalicza” kontroli przez osłabienie jej ustawień albo pominięcie hooków gita.
// Znane luki (polecenia nie są parsowane jak w powłoce): aliasy gita, zmienne GIT_CONFIG_*,
// bash -c "...", Invoke-Expression, skrypty .ps1/.sh, zapis pliku poleceniem powłoki (>, Set-Content, sed -i).

const NAZWY = new Set([
  // ESLint, Prettier, Biome, Stylelint, Markdownlint
  '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml', '.eslintrc.yaml',
  '.prettierrc', '.prettierrc.js', '.prettierrc.cjs', '.prettierrc.json', '.prettierrc.yml', '.prettierrc.yaml',
  'biome.json', 'biome.jsonc', '.biome.json', '.biome.jsonc',
  '.stylelintrc', '.stylelintrc.json', '.stylelintrc.yml', '.stylelintrc.yaml', '.stylelintrc.js', '.stylelintrc.cjs',
  '.markdownlint.json', '.markdownlint.jsonc', '.markdownlint.yaml', '.markdownlint.yml',
  // Python: ruff, pytest, pokrycie, mypy
  'ruff.toml', '.ruff.toml', 'pytest.ini', '.coveragerc', 'mypy.ini', '.mypy.ini',
  // inne kontrole
  '.shellcheckrc', '.pre-commit-config.yaml', '.editorconfig',
])
// rodziny nazw: eslint.config.*, prettier.config.*, stylelint.config.*, tsconfig*.json, jest/vitest/playwright.config.*
const WZORY = [
  /^(eslint|prettier|stylelint|jest|vitest|playwright)\.config\.[cm]?[jt]s$/,
  /^tsconfig(\.[\w-]+)?\.json$/,
]

/** Ścieżka z ukośnikami `/`, bez cudzysłowów; wielkość liter zachowana. */
function ukosniki(p: string): string {
  return p.trim().replace(/^(["'])(.*)\1$/, '$2').replace(/\\/g, '/')
}

/** Czy plik ustawia kontrolę jakości (linter, typy, testy, hooki gita, CI). */
export function chroniony(sciezka: string): boolean {
  const p = ukosniki(sciezka)
  const nazwa = (p.split('/').pop() ?? '').toLowerCase()
  if (NAZWY.has(nazwa) || WZORY.some(w => w.test(nazwa))) return true
  const male = `/${p.toLowerCase()}`
  if (male.includes('/.husky/')) return true
  return /\/\.github\/workflows\/[^/]+\.ya?ml$/.test(male)
}

/** Ścieżka bezwzględna: względną dokleja do folderu sesji. */
export function bezwzgledna(sciezka: string, cwd: string): string {
  const p = ukosniki(sciezka)
  if (/^[a-zA-Z]:\//.test(p) || p.startsWith('/') || p.startsWith('~')) return p
  return `${ukosniki(cwd).replace(/\/+$/, '')}/${p.replace(/^\.\//, '')}`
}

const CHRONIONE_GIT = new Set(['commit', 'push', 'merge', 'cherry-pick', 'rebase', 'am'])
// krótkie opcje commit, które biorą wartość (po nich reszta grupy to wartość, nie flagi)
const Z_WARTOSCIA = new Set(['m', 'F', 'C', 'c', 't'])

/** Polecenie bez tekstów w cudzysłowach (komunikat commita nie jest flagą). */
function bezCytatow(polecenie: string): string {
  return polecenie.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, ' Q ')
}

/** Czy grupa krótkich flag commit zawiera -n (= --no-verify), np. -n, -an, ale nie -mn (n to wartość -m). */
function krotkieN(slowo: string): boolean {
  if (!/^-[a-zA-Z]+$/.test(slowo)) return false
  for (const z of slowo.slice(1)) {
    if (z === 'n') return true
    if (Z_WARTOSCIA.has(z)) return false
  }
  return false
}

const dlugieNoVerify = (s: string) => s.length >= 6 && '--no-verify'.startsWith(s)

/** Powód blokady, gdy polecenie pomija hooki gita; undefined = w porządku. */
export function obejscieHookow(polecenie: string): string | undefined {
  const czyste = bezCytatow(polecenie)
  for (const odcinek of czyste.split(/&&|\|\||[;|\n&]/)) {
    const slowa = odcinek.trim().split(/\s+/).filter(Boolean)
    const g = slowa.findIndex(s => /(^|[\\/])git(\.exe)?$/i.test(s))
    if (g < 0) continue
    const reszta = slowa.slice(g + 1)
    // git -c core.hooksPath=... <cokolwiek>
    for (const [i, s] of reszta.entries()) {
      const wartosc = s === '-c' || s === '--config-env' ? reszta[i + 1] ?? '' : s.startsWith('-c') ? s.slice(2) : ''
      if (/^core\.hookspath=/i.test(wartosc)) return 'zmiana core.hooksPath wyłącza hooki gita'
    }
    // pierwsze słowo, które nie jest opcją globalną = podpolecenie
    let i = 0
    for (let s = reszta[i]; s !== undefined && s.startsWith('-'); s = reszta[i]) {
      i += ['-c', '-C', '--config-env', '--git-dir', '--work-tree'].includes(s) ? 2 : 1
    }
    const pod = reszta[i]
    const opcje = reszta.slice(i + 1)
    if (pod === 'config') {
      const k = opcje.findIndex(s => /^core\.hookspath$/i.test(s))
      if (k >= 0 && opcje[k + 1] !== undefined && !opcje.some(s => ['--get', '--unset', '--get-all', '-l', '--list'].includes(s))) {
        return 'ustawienie core.hooksPath wyłącza hooki gita'
      }
      continue
    }
    if (!pod || !CHRONIONE_GIT.has(pod)) continue
    if (opcje.some(dlugieNoVerify)) return `--no-verify przy git ${pod} pomija hooki (kontrole)`
    if (pod === 'commit' && opcje.some(krotkieN)) return '-n przy git commit to --no-verify - pomija hooki (kontrole)'
  }
  return undefined
}
