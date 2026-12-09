// Czyste funkcje strażnika kolizji (bez silnika) - łatwe do testu.
// normujSciezke na podstawie normPath z Collision Guard (nateherkai/claude-code-mods, MIT, (c) Nate Herk).

export const MIN = 60_000

export type Plik = { sciezka: string; at: number }
export type Rejestr = { id: string; tytul: string; cwd: string; at: number; koniec: boolean; pliki: Record<string, Plik> }
export type Trafienie = { inna: Rejestr; at: number }

// Jeden klucz dla każdej pisowni tej samej ścieżki: C:\a = c:/a = /c/a (Git Bash), względna = względem folderu sesji.
export function normujSciezke(p: string, cwd: string): string {
  let s = String(p || '').trim().replace(/\\/g, '/')
  if (!s) return ''
  if (/^\/[a-zA-Z]\//.test(s)) s = `${s[1]}:${s.slice(2)}`
  const bezwzgledna = /^[A-Za-z]:\//.test(s) || s.startsWith('/')
  if (!bezwzgledna && cwd) s = `${String(cwd).replace(/\\/g, '/').replace(/\/+$/, '')}/${s}`
  const czesci: string[] = []
  for (const c of s.split('/')) {
    if (c === '.' || (c === '' && czesci.length)) continue
    if (c === '..') {
      if (czesci.length > 1) czesci.pop()
      continue
    }
    czesci.push(c)
  }
  s = czesci.join('/')
  // Windows nie rozróżnia wielkości liter
  return /^[A-Za-z]:/.test(s) ? s.toLowerCase() : s
}

// Najnowsza zmiana tego pliku przez inną otwartą sesję w oknie czasu, chyba że już ją zatwierdziłeś.
export function kolizja(klucz: string, inne: Rejestr[], teraz: number, oknoMin: number, zatwierdzone: Map<string, number>): Trafienie | null {
  let naj: Trafienie | null = null
  for (const o of inne) {
    const f = o.pliki?.[klucz]
    if (!f || teraz - f.at > oknoMin * MIN) continue
    if ((zatwierdzone.get(`${klucz}|${o.id}`) ?? 0) >= f.at) continue
    if (!naj || f.at > naj.at) naj = { inna: o, at: f.at }
  }
  return naj
}

// Rejestr innej sesji liczy się, gdy nie jest zamknięty i ruszał się niedawno (sesja bez pulsu = zamknięta).
export function zywy(r: unknown, teraz: number, zyjeMin: number): r is Rejestr {
  const v = r as Rejestr | null
  return !!v && typeof v === 'object' && !v.koniec && typeof v.at === 'number' && teraz - v.at <= zyjeMin * MIN && typeof v.pliki === 'object'
}

export const nazwaPliku = (p: string) => String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
export const przytnij = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
export const temu = (ms: number) => (ms < MIN ? 'przed chwilą' : `${Math.round(ms / MIN)} min temu`)
export const nazwaSesji = (r: Rejestr) => r.tytul || nazwaPliku(r.cwd) || 'inna sesja'
// Tekst polecenia bez wstrzykniętych przypomnień systemowych
export const czystyTytul = (t: string) => t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(/\s+/g, ' ').trim()

// Zapasowa nazwa z polecenia, gdy silnik nie podał tytułu sesji: komenda („/…”) nie nazywa sesji,
// a z briefu sesji uruchomionej przez inną sesję („Background …” + „Task:”) liczy się samo zadanie.
export function tytulZPolecenia(t: string): string {
  let s = String(t || '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
  if (/^\s*Background \(from the session that started this one\):/.test(s)) {
    const i = s.search(/\n\s*Task:\s*\n/)
    if (i < 0) return ''
    s = s.slice(i).replace(/^\s*Task:\s*/, '')
  }
  s = czystyTytul(s)
  return s.startsWith('/') ? '' : s
}
