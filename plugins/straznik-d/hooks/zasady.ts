// Strażnik D - czyste reguły (bez $), testowane w tests/straznik-d.test.ts.
// Ścieżki Windows: porównanie bez wielkości liter, segment po segmencie, z tolerancją nazw 8.3 (SEBAST~1).
// kontrola-repo: dysk D celowo - D:\ to tu dane (dozwolony dysk), nie odczyt z dysku.

/** Ścieżka bezwzględna z `\`, `.` i `..` złożonymi, wielkość liter zachowana; undefined = nie da się ustalić miejsca. */
export function normalizuj(surowa: string, dom: string, cwd: string): string | undefined {
  let p = surowa.trim().replace(/^(["'])(.*)\1$/, '$2')
  if (!p) return undefined
  // \\?\C:\... (długie ścieżki Windows) = C:\...; \\?\UNC\... = udział sieciowy
  if (/^[\\/][\\/][?.][\\/]/.test(p)) {
    p = p.slice(4)
    if (/^unc[\\/]/i.test(p)) return undefined
  }
  // folder domowy: ~, $HOME, ${HOME}, $env:USERPROFILE, %USERPROFILE%
  const domowy = /^(~|\$HOME|\$\{HOME\}|\$env:USERPROFILE|%USERPROFILE%)(?=$|[\\/])/i.exec(p)
  if (domowy) {
    if (!dom) return undefined
    p = dom + p.slice(domowy[0].length)
  }
  // Git Bash: /c/Users/... = C:\Users\...
  const gitBash = /^\/([a-zA-Z])(?=$|\/)/.exec(p)
  if (gitBash) p = `${gitBash[1]}:${p.slice(2) || '\\'}`
  p = p.replace(/\//g, '\\')
  if (p.startsWith('\\\\')) return undefined // udział sieciowy \\serwer\...
  if (/^[a-zA-Z]:(?!\\)/.test(p)) return undefined // D:plik - względem folderu bieżącego na tamtym dysku
  if (p.startsWith('\\')) {
    const dysk = /^[a-zA-Z]:/.exec(cwd)
    if (!dysk) return undefined
    p = dysk[0] + p
  }
  if (!/^[a-zA-Z]:\\/.test(p)) {
    const baza = normalizuj(cwd, dom, '')
    if (!baza) return undefined
    p = `${baza}\\${p}`
  }
  const [dysk, ...reszta] = p.split('\\')
  const segmenty: string[] = []
  for (const s of reszta) {
    if (s === '' || s === '.') continue
    if (s === '..') segmenty.pop()
    else segmenty.push(s)
  }
  return [`${dysk!.toUpperCase()}`, ...segmenty].join('\\') || undefined
}

// Nazwa 8.3 (SEBAST~1) pasuje do długiej (Sebastian-ASUS), gdy jej początek zgadza się z długą bez znaków spoza 8.3.
function krotka(k: string, d: string): boolean {
  const m = /^([^~.]{1,6})~\d+(\.[^.]{0,3})?$/.exec(k)
  if (!m) return false
  const dluga = d.toUpperCase().replace(/[^A-Z0-9_\-$%'@~`!(){}^#&]/g, '')
  return dluga.startsWith(m[1]!.toUpperCase())
}

function takiSam(a: string, b: string): boolean {
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  return x === y || krotka(a, b) || krotka(b, a)
}

/** Czy ścieżka `p` to `korzen` albo leży pod nim (obie po normalizuj). `.claude-kopia` nie leży pod `.claude`. */
export function podSciezka(p: string, korzen: string): boolean {
  const a = p.split('\\').filter(Boolean)
  const b = korzen.split('\\').filter(Boolean)
  if (b.length === 0 || a.length < b.length) return false
  return b.every((s, i) => takiSam(a[i]!, s))
}

/** Gdzie wolno zapisywać bez pytania: dysk D i foldery konfiguracji narzędzi w folderze domowym. */
export function korzenie(dom: string): string[] {
  const k = ['D:\\']
  const d = dom ? normalizuj(dom, '', '') : undefined
  if (d) k.push(`${d}\\.claude`, `${d}\\.codex`, `${d}\\.agents`)
  return k
}

export function dozwolona(p: string, k: string[]): boolean {
  return k.some(r => podSciezka(p, r))
}

/** Znane junctiony z folderu domowego na D (CLAUDE.md projektu 007, „Miny”). */
export function znaneJunctiony(dom: string): string[] {
  const d = dom ? normalizuj(dom, '', '') : undefined
  return d ? [`${d}\\.agent-browser`, `${d}\\Documents\\Codex`] : []
}

// Polecenia usuwające (PowerShell, cmd, Bash) i ich flaga „rekursywnie”.
const USUWA = new Set(['remove-item', 'rm', 'ri', 'del', 'rd', 'rmdir', 'erase'])
const REKURSYWNIE = /^(-rec(u(r(s(e)?)?)?)?|--recursive|-[fivdRr]*[rR][fivdRr]*|\/s(\/q)?|\/q\/s)$/i

function slowa(tekst: string): string[] {
  const wynik: string[] = []
  for (const m of tekst.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) wynik.push(m[1] ?? m[2] ?? m[3] ?? '')
  return wynik
}

function odcinki(polecenie: string): string[] {
  // podział na ; && || | & i nowe linie poza cudzysłowami
  const wynik: string[] = []
  let biezacy = ''
  let cudzyslow = ''
  for (const z of polecenie) {
    if (cudzyslow) {
      if (z === cudzyslow) cudzyslow = ''
      biezacy += z
    } else if (z === '"' || z === "'") {
      cudzyslow = z
      biezacy += z
    } else if (z === ';' || z === '&' || z === '|' || z === '\n' || z === '\r') {
      if (biezacy.trim()) wynik.push(biezacy)
      biezacy = ''
    } else biezacy += z
  }
  if (biezacy.trim()) wynik.push(biezacy)
  return wynik
}

/** Cele rekursywnego usuwania w poleceniu powłoki (surowe, bez cudzysłowów). Bez flagi rekursji - nic. */
export function usuniecia(polecenie: string): string[] {
  const cele: string[] = []
  for (const odc of odcinki(polecenie)) {
    let s = slowa(odc)
    if (s[0] === '&' || s[0] === '.') s = s.slice(1)
    // cmd /c rmdir ... albo cmd /c "rmdir /s x"
    if (/^cmd(\.exe)?$/i.test(s[0] ?? '') && /^\/[ck]$/i.test(s[1] ?? '')) {
      s = s.slice(2)
      if (s.length === 1 && /\s/.test(s[0]!)) s = slowa(s[0]!)
    }
    const czasownik = (s[0] ?? '').toLowerCase().replace(/^.*[\\/]/, '').replace(/\.exe$/, '')
    if (!USUWA.has(czasownik)) continue
    const argumenty = s.slice(1)
    if (!argumenty.some(a => REKURSYWNIE.test(a))) continue
    for (const a of argumenty) {
      if (!a || REKURSYWNIE.test(a) || a.startsWith('-') || /^\/[a-z](\/[a-z])*$/i.test(a)) continue
      cele.push(a)
    }
  }
  return cele
}

/** Część ścieżki przed pierwszym segmentem z * albo ? (dla celów z symbolem wieloznacznym). */
export function bezWieloznacznych(p: string): string {
  const segmenty = p.split('\\')
  const i = segmenty.findIndex(s => /[*?]/.test(s))
  return i < 0 ? p : segmenty.slice(0, Math.max(i, 1)).join('\\')
}
