// mody-oszczedzajace 0.1.0 (10.12.2026) - cztery mody oszczędzające tokeny (decyzje użytkownika 09.12, STAN pkt 0):
//  (a) zrzuty: zrzut ekranu z przeglądarki (wbudowanej i Chrome) w skali 0,5 (~1/4 tokenów obrazu), gdy model nie podał skali
//  (d) input-router: duży dokument (≥ 60 tys. znaków) czytany w całości → Sonnet robi notatki, Claude dostaje notatki
//      + wskazówkę, jak doczytać fragment (Read z offset/limit). Kod źródłowy nigdy nie jest streszczany.
//  (e) Reflect: polecenie wyglądające na poprawkę → pod koniec tury pasek pyta „Zapamiętać jako zasadę?”;
//      zapis robi Claude dopiero po kliknięciu, zgodnie z minami (CLAUDE.md tylko z kopią .bak i diffem). Bez modelu.
//  (f) brain dump - usunięty w 0.3.0 (użytkownik 10.12): notatki docs/INBOX.md lądowały w złych repozytoriach.
//  (g) Uporządkuj (0.2.0, użytkownik 09.12): długa wiadomość (dyktowana) → po Enterze okienko „Uporządkować?”;
//      tak = Sonnet układa ją w strukturę i zadaje 1-3 pytania z odpowiedziami do kliknięcia, wynik wraca do pola
//      (przeglądasz i wysyłasz Enterem); nie = wiadomość idzie bez zmian. 0.4.3: tylko wiadomości od użytkownika.
//  (h) wyniki (0.4.0; 0.4.1: listy plików bez zmian, bez narzędzia pelny_wynik nie skraca): długi wynik udanego polecenia Bash/PowerShell (testy, instalacje, buildy) → zwięzła wersja:
//      początek, błędy, ostrzeżenia, podsumowania i ostatnie linie + informacja, ile pominięto i jak zobaczyć całość.
//      Polecenie z błędem, odczyt pliku, wyszukiwanie, diff i polecenia z własnym limitem - bez zmian.
//  (i) odczyty (0.4.0): ponowny Read całego pliku, który się nie zmienił od odczytu w tej rozmowie → krótka informacja
//      zamiast treści; kolejny odczyt tego samego pliku zawsze daje pełną treść. Pamięć czyści /compact, /clear, /resume.
//  (h) i (i) napisane od zera na podstawie listy praktyk (docs/PRAKTYKI-TOKEN-OPTIMIZER.md w 007srodowisko-d),
//      bez kodu Token Optimizera (licencja niekomercyjna).
// Każdy mod da się wyłączyć: /mody-oszczedzajace (lista), /mody-oszczedzajace off zrzuty|router|reflect|porzadkuj|wyniki|odczyty.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ToolCallResult } from 'claude-code'
import type { Poprawka } from '../types'

const poprawka = atom({ plugin: 'mody-oszczedzajace', key: 'poprawka' } as const, null as Poprawka)

const MODEL_ROUTER = 'claude-sonnet-5-5' // jakość przed oszczędnością (07.12): Sonnet, nie Haiku
const K_WYL = 'wylaczone'
const MODY = ['zrzuty', 'router', 'reflect', 'porzadkuj', 'wyniki', 'odczyty'] as const
type Mod = (typeof MODY)[number]

const PROG_ROUTERA = 30_000 // znaków (~8 tys. tokenów); 0.1.2: Read sam ucina duży plik do ~37 tys. znaków, więc próg 60 tys. nigdy nie działał
// tylko dokumenty do czytania; HTML, JSON, YAML, XML to pliki do edycji albo dane z dokładnymi wartościami - nigdy streszczenia
const DOKUMENTY = /\.(md|markdown|txt|log|csv|tsv|srt|vtt|rst)$/i
// pliki, które agent edytuje: pamięć i konfiguracja projektu, cały docs/ (STAN, plany, audyty)
const NIE_RUSZAJ = /(^|[\\/])(CLAUDE|AGENTS|README|CHANGELOG|SKILL|MEMORY)\.md$|(^|[\\/])(docs|\.claude|memory)[\\/]/i
// notatki raz na plik w danej wersji (ścieżka + długość): drugi odczyt nie płaci za Sonnet ponownie
const pamiecNotatek = new Map<string, string>()

// Reflect: zwroty typowe dla poprawki albo stałej prośby (bez modelu - regex, zero kosztu)
// 0.1.1: początek wiadomości ALBO typowy zwrot w dowolnym miejscu (poprawki użytkownika rzadko zaczynają się od „nie”)
const POPRAWKA = /^\s*(nie[,!. ]|nie tak|źle|zle|błąd|to nie|zamiast\b)|\b(zawsze|nigdy|nie rób|nie używaj|nie powinien|nie powinno|przestań|pamiętaj|od teraz|na przyszłość|mówiłem|mówiłam|prosiłem|prosiłam|powinien|powinno|ma być|nie ma być|zrób tak,? żeby|następnym razem|automatycznie)\b/i

// długa, luźna wiadomość (próg Uporządkuj); pomijane: komendy, kod, wklejki
const PROG_DLUGA = 1000 // 0.3.1 (użytkownik 10.12): było 1500
// 0.3.2: dyktowanie wkleja tekst, więc aplikacja owija go w <pasted_content> - oceniamy treść w środku
// (kod, logi i dane dalej odpada na ``` i znakach kodu)
const bezWklejki = (t: string) => t.replace(/<\/?pasted_content[^>]*>/g, '').trim()
const wygladaNaProze = (surowy: string) => {
  const t = bezWklejki(surowy)
  return t.length >= PROG_DLUGA && !t.startsWith('/') && !t.startsWith('Reflect:') && !/```|<!-- reply/.test(t) &&
    (t.match(/[{};<>=]/g)?.length ?? 0) < t.length / 100
}

const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
async function wlaczony($: EngineInterface, m: Mod): Promise<boolean> {
  try {
    return !lista<string>(await $.store.get(K_WYL)).includes(m)
  } catch {
    return true
  }
}

// ---------- (a) zrzuty ----------
const ZRZUT_NARZ = /^mcp__((remote-devices__)?Claude_Browser|claude-in-chrome)__computer$/
type Akcja = { name?: string; input?: Record<string, unknown> }
function pomniejsz(we: Record<string, unknown>): Record<string, unknown> {
  return we.action === 'screenshot' && we.scale == null ? { ...we, scale: 0.5 } : we
}

// ---------- (d) input-router ----------
type Plik = { filePath: string; content: string; numLines: number; startLine: number; totalLines: number }
async function notatki($: EngineInterface, sciezka: string, tresc: string) {
  const prompt = `Jesteś asystentem, który czyta długi dokument za głównego agenta, żeby oszczędzić jego kontekst.
Napisz notatki robocze (po polsku, do ~1200 słów): o czym jest dokument, jego struktura (nagłówki z numerami linii, jeśli są),
kluczowe fakty, liczby, nazwy, decyzje i wszystko, co agent może potrzebować zacytować - z numerami linii.
Nie dodawaj niczego spoza dokumentu. Plik: ${sciezka}

<dokument>
${tresc.slice(0, 400_000)}
</dokument>`
  return $.model.complete({ model: MODEL_ROUTER, prompt, maxTokens: 3000, timeoutMs: 120_000 })
}

// ---------- (h) wyniki ----------
const WYNIK_MIN_ZNAKOW = 4000 // poniżej host i tak pokazuje mało; skrót nie jest wart ryzyka
const WYNIK_MIN_LINII = 60 // jedna długa linia (np. JSON w jednym wierszu) - bez zmian
const GLOWA = 15
const OGON = 40 // podsumowania testów i instalacji są na końcu
const MAX_WAZNYCH = 80 // więcej ważnych linii w środku = za dużo sygnału, żeby ciąć → bez zmian
const ZYSK_MIN = 0.3 // skrót musi oszczędzić ≥ 30% znaków
const BLAD = /\b(error|errors|err!|fail|failed|failure|failures|fatal|panic|exception|traceback|denied|refused|błąd|błędy|bledy|blad)\b|nie udało|nie można|✗|✘|❌/i
const WAZNE = /\b(warn|warning|warnings|deprecated|cannot|could not|unable|not found|missing|timed out|timeout|ostrzeżenie|uwaga)\b|^\s*(E|W)\d{3,}\b/i
const PODSUMOWANIE = /\b\d+\s+(passed|failed|skipped|tests?|errors?|warnings?|packages?|files?)\b|\b(tests?|suites?|summary|total|razem|wynik)\s*:/i
// polecenia, których wynik model chce zobaczyć dosłownie: odczyt plików, wyszukiwanie, diff, dane, jawny limit
const NIE_SKRACAJ = new RegExp(
  [
    String.raw`(^|[;&|(\n]\s*)(cat|type|more|less|bat|head|tail|sed|awk|jq|yq|xxd|od|nl|grep|egrep|rg|ag|findstr|ls|dir|tree|find|Get-ChildItem|gci|diff|fc|comm|curl|wget|Get-Content|gc|Select-String|sls|Format-Hex|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)(\s|$)`,
    String.raw`\bgit(\s+-C\s+\S+)?\s+(diff|show|log|blame|grep|cat-file|format-patch|status\s+(--porcelain|-s|--short))\b`,
    String.raw`\bgh\s+(api|pr\s+(diff|view)|issue\s+view|run\s+view)\b`,
    String.raw`Select-Object\s+(-First|-Last|-Skip|-Index)|\s-(TotalCount|Tail|Head)\b`,
    String.raw`--json\b|--porcelain\b|ConvertTo-Json|ConvertFrom-Json|-o\s*json\b|--output[= ]json\b`,
  ].join('|'),
  'i',
)
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g
// pełne wyniki w pamięci modułu (ostatnie 20): narzędzie pelny_wynik je oddaje; po przeładowaniu pluginu znikają
const pelneWyniki = new Map<number, { komenda: string; tekst: string }>()
let nastepnyWynik = 1
let pelnyGotowy = false // 0.4.1: true dopiero po rejestracji narzędzia pelny_wynik
const NARZ_PELNY = 'pelny_wynik'

export function skrocWynik(surowy: string, id: number): string | null {
  const tekst = surowy.replace(ANSI, '')
  if (tekst.length < WYNIK_MIN_ZNAKOW) return null
  const linie = tekst.split(/\r?\n/)
  const n = linie.length
  if (n < WYNIK_MIN_LINII) return null
  // gęste błędy (np. 2>&1) - model potrzebuje całości
  const bledy = linie.filter(l => BLAD.test(l)).length
  if (bledy >= 3 && bledy > n * 0.1) return null
  const zostaw = new Set<number>()
  for (let i = 0; i < GLOWA; i++) zostaw.add(i)
  for (let i = n - OGON; i < n; i++) zostaw.add(i)
  let wazne = 0
  for (let i = GLOWA; i < n - OGON; i++) {
    const l = linie[i] as string
    if (BLAD.test(l) || WAZNE.test(l) || PODSUMOWANIE.test(l)) {
      zostaw.add(i)
      wazne++
    }
  }
  if (wazne > MAX_WAZNYCH) return null
  const wyj: string[] = []
  let pominieto = 0
  let start = -1
  const zamknij = (i: number) => {
    if (start < 0) return
    wyj.push(`… [wyniki: pominięto linie ${start + 1}-${i} (${i - start})] …`)
    pominieto += i - start
    start = -1
  }
  for (let i = 0; i < n; i++) {
    if (zostaw.has(i)) {
      zamknij(i)
      wyj.push(linie[i] as string)
    } else if (start < 0) start = i
  }
  zamknij(n)
  // samosprawdzenie: każda linia z błędem jest w skrócie
  for (let i = 0; i < n; i++) if (BLAD.test(linie[i] as string) && !zostaw.has(i)) return null
  wyj.push(
    `[wyniki: pokazano ${n - pominieto} z ${n} linii; pominięte linie ze środka nie zawierały słów błąd/ostrzeżenie/podsumowanie. ` +
      `Całość: narzędzie mcp__mody-oszczedzajace__${NARZ_PELNY} z id=${id} (opcjonalnie od/do = numery linii); nie uruchamiaj polecenia ponownie tylko po to.]`,
  )
  const wynik = wyj.join('\n')
  return wynik.length <= tekst.length * (1 - ZYSK_MIN) ? wynik : null
}

type WynikPolecenia = { stdout?: string; interrupted?: boolean; isImage?: boolean; backgroundTaskId?: string; persistedOutputPath?: string; stdoutHoldsOutputEnd?: boolean }

// ---------- (i) odczyty ----------
const ODCZYT_MIN_ZNAKOW = 2000 // mniejszy plik taniej przeczytać ponownie, niż ryzykować
const ODCZYT_MAX_BAJTOW = 2_000_000
const ODCZYT_WAZNY_MS = 30 * 60_000 // po dłuższej przerwie silnik może wyczyścić stare wyniki narzędzi z kontekstu
type Wpis = { hash: string; size: number; mtime: number; at: number; idUzycia?: string; znaki: number; linie: number; odmowa: boolean }
const odczyty = new Map<string, Wpis>()
export const kluczSciezki = (p: string) => (/^[a-z]:/i.test(p) || p.includes('\\') ? p.replace(/\\/g, '/').toLowerCase() : p)
export function skrot(t: string): string {
  let x = 0x811c9dc5
  for (let i = 0; i < t.length; i++) {
    x ^= t.charCodeAt(i)
    x = Math.imul(x, 0x01000193) >>> 0
  }
  return `${t.length}:${x.toString(16)}`
}
async function stanPliku($: EngineInterface, sciezka: string): Promise<{ hash: string; size: number; mtime: number } | null> {
  const s = await $.fs.stat(sciezka)
  if (s.kind !== 'file' || s.size > ODCZYT_MAX_BAJTOW) return null
  const t = await $.fs.read(sciezka)
  if (typeof t !== 'string') return null
  return { hash: skrot(t), size: s.size, mtime: s.mtimeMs }
}
// czy wynik wcześniejszego Read nadal jest w rozmowie (nie zniknął przy kompaktowaniu ani czyszczeniu starych wyników)
async function wciazWRozmowie($: EngineInterface, idUzycia: string, znaki: number): Promise<boolean> {
  const wiad = await $.session.messages({ as: 'api' })
  for (const m of wiad) {
    if (!Array.isArray(m.content)) continue
    for (const b of m.content as unknown as { type?: string; tool_use_id?: string; content?: unknown }[]) {
      if (b?.type !== 'tool_result' || b.tool_use_id !== idUzycia) continue
      const c = b.content
      const dl = typeof c === 'string' ? c.length : lista<{ text?: string }>(c).reduce((s, x) => s + (x?.text?.length ?? 0), 0)
      return dl >= znaki * 0.5
    }
  }
  return false
}
async function odczytZPamieci($: EngineInterface, sciezka: string, idUzycia: string | undefined): Promise<string | null> {
  const w = odczyty.get(kluczSciezki(sciezka))
  if (!w || !w.idUzycia || w.odmowa || w.idUzycia === idUzycia) return null
  if (Date.now() - w.at > ODCZYT_WAZNY_MS) return null
  const st = await stanPliku($, sciezka)
  if (!st || st.size !== w.size || st.mtime !== w.mtime || st.hash !== w.hash) return null
  if (!(await wciazWRozmowie($, w.idUzycia, w.znaki))) return null
  w.odmowa = true // wyjście awaryjne: następny odczyt tego pliku zawsze pełny
  const kiedy = new Date(w.at).toTimeString().slice(0, 5)
  return `[odczyty: plik ${sciezka.split(/[\\/]/).pop()} (${w.linie} linii) nie zmienił się od odczytu o ${kiedy} - jego pełna treść jest wyżej w rozmowie, więc nie wysyłam jej drugi raz (oszczędność ok. ${Math.round(w.znaki / 4 / 100) / 10} tys. tokenów). ` +
    `Edycja działa normalnie. Fragment: Read z offset/limit. Jeśli nie widzisz treści wyżej, przeczytaj plik jeszcze raz - następny odczyt da pełną treść.]`
}

// ---------- (g) Uporządkuj ----------
// tekst, który mod sam wpisał do pola - jego wysłanie nie pyta drugi raz (zmienna modułu: po przeładowaniu pyta, co jest bezpieczne)
let wpisanyPrzezMod = ''
type Pytanie = { pytanie: string; opcje: string[] }
export function parsujUporzadkowanie(surowe: string): { wiadomosc: string; pytania: Pytanie[] } | null {
  const m = surowe.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    const j = JSON.parse(m[0]) as { wiadomosc?: unknown; pytania?: unknown }
    if (typeof j.wiadomosc !== 'string' || !j.wiadomosc.trim()) return null
    const pytania = lista<{ pytanie?: unknown; opcje?: unknown }>(j.pytania)
      .map(q => ({
        pytanie: String(q.pytanie ?? '').trim(),
        opcje: lista<unknown>(q.opcje).map(o => String(o).trim().slice(0, 60)).filter(Boolean).slice(0, 4),
      }))
      .filter(q => q.pytanie && q.opcje.length >= 2)
      .slice(0, 3)
    return { wiadomosc: j.wiadomosc.trim(), pytania }
  } catch {
    return null
  }
}
async function uporzadkuj($: EngineInterface, tekst: string): Promise<string | null> {
  const prompt = `Użytkownik podyktował długą wiadomość do agenta AI (Claude Code). Uporządkuj ją, zanim trafi do agenta.
Zasady: po polsku, w pierwszej osobie użytkownika, bez dopisywania faktów i bez gubienia żadnej prośby, liczby, nazwy ani warunku.
Usuń powtórzenia i wtrącenia. Struktura w Markdown: "Cel:" (1-2 zdania), "Co zrobić:" (lista), "Warunki i ograniczenia:" (lista, pomiń, gdy brak), "Kontekst:" (pomiń, gdy brak).
Potem do 3 pytań doprecyzowujących - tylko gdy odpowiedź naprawdę zmienia wynik (zero pytań to dobra odpowiedź).
Każde pytanie: 2-4 krótkie odpowiedzi do kliknięcia (do 5 słów), rekomendowana pierwsza.
Odpowiedz WYŁĄCZNIE JSON: {"wiadomosc": "...", "pytania": [{"pytanie": "...?", "opcje": ["...", "..."]}]}

<wiadomosc>
${tekst.slice(0, 40_000)}
</wiadomosc>`
  $.ui.status('Uporządkuj: Sonnet porządkuje wiadomość…')
  const r = await $.model.complete({ model: MODEL_ROUTER, prompt, maxTokens: 3000, timeoutMs: 90_000 })
  $.ui.status(undefined)
  if (!r.isAnswered) return null
  const u = parsujUporzadkowanie(r.text)
  if (!u) return null
  const odp: string[] = []
  for (const q of u.pytania) {
    try {
      const a = await $.ui.ask(q.pytanie.endsWith('?') ? q.pytanie : `${q.pytanie}?`, { options: q.opcje, header: 'Doprecyzuj' })
      odp.push(`- ${q.pytanie} → ${a}`)
    } catch {
      // pominięte pytanie - bez odpowiedzi
    }
  }
  return odp.length ? `${u.wiadomosc}\n\nDoprecyzowania:\n${odp.join('\n')}` : u.wiadomosc
}

// ---------- (e) Reflect: wysłanie prośby o zapis ----------
async function zapiszRegule($: EngineInterface, tekst: string) {
  const prosba = `Reflect: moja wcześniejsza poprawka brzmiała: „${tekst.slice(0, 600)}”. Zapisz ją jako stałą zasadę jednym zdaniem z dzisiejszą datą: w pamięci (memory), a jeśli dotyczy całego projektu - w CLAUDE.md projektu (najpierw kopia .bak i pokazany diff). Najpierw sprawdź, czy taka zasada już nie istnieje.`
  try {
    const r = await $.prompt.submit({ text: prosba, asUser: true })
    if (r.drop === undefined) return
  } catch {
    // poniżej: tekst w polu
  }
  const f = await $.prompt.fill({ text: prosba })
  $.ui.toast(f.isFilled ? 'Reflect: prośba jest w polu - naciśnij Enter' : 'Reflect: nie udało się wysłać prośby')
}

// (e) Reflect: tylko obserwuje wysyłaną wiadomość
async function obserwuj<T>($: EngineInterface, tekst: string, dalej: () => Promise<T>): Promise<T> {
    try {
      const t = tekst.trim()
      const zwykly = t.length >= 8 && t.length < PROG_DLUGA && !t.startsWith('/') && !t.startsWith('Reflect:')
      if (zwykly && POPRAWKA.test(t) && (await wlaczony($, 'reflect'))) {
        await update($, poprawka, () => ({ tekst: t, at: Date.now() }))
      } else if (!t.startsWith('Reflect:')) {
        await update($, poprawka, () => null)
      }
    } catch {
      // obserwator
    }
    return dalej()
}

// (h) wyniki: Bash i PowerShell - dopiero po wykonaniu, tylko udane
async function wyniki($: EngineInterface, komenda: string, r: { result?: unknown; isError?: boolean; deny?: string }) {
  try {
    if (!pelnyGotowy || r.deny !== undefined || r.isError) return r // bez narzędzia pelny_wynik nie ma drogi do całości → nie skracaj
    const w = r.result as WynikPolecenia | undefined
    if (!w || typeof w.stdout !== 'string' || w.interrupted || w.isImage || w.backgroundTaskId || w.persistedOutputPath || w.stdoutHoldsOutputEnd) return r
    if (w.stdout.length < WYNIK_MIN_ZNAKOW || NIE_SKRACAJ.test(komenda)) return r
    if (!(await wlaczony($, 'wyniki'))) return r
    const id = nastepnyWynik
    const krotki = skrocWynik(w.stdout, id)
    if (!krotki) return r
    nastepnyWynik++
    pelneWyniki.set(id, { komenda, tekst: w.stdout.replace(ANSI, '') })
    if (pelneWyniki.size > 20) pelneWyniki.delete(pelneWyniki.keys().next().value as number)
    $.ui.status(`wyniki: ${Math.round(w.stdout.length / 1000)} → ${Math.round(krotki.length / 1000)} tys. znaków`)
    return { result: { ...w, stdout: krotki } }
  } catch {
    return r
  }
}

// (d) input-router: tylko Read całego dużego dokumentu
async function routuj($: EngineInterface, e: { file_path: string }, r: ToolCallResult) {
  try {
    const we = e as unknown as { file_path: string; offset?: number; limit?: number; pages?: string }
    if (we.offset != null || we.limit != null || we.pages != null) return r
    // subagent (np. work-smart) ma czytać źródło w całości
    if ((e as unknown as { agentId?: string }).agentId) return r
    if (!DOKUMENTY.test(we.file_path) || NIE_RUSZAJ.test(we.file_path)) return r
    if (r.deny !== undefined || r.isError) return r
    const wynik = r.result as unknown as { type?: string; file?: Plik } | undefined
    if (wynik?.type !== 'text' || !wynik.file || wynik.file.content.length < PROG_ROUTERA) return r
    if (!(await wlaczony($, 'router'))) return r
    const klucz = `${wynik.file.filePath}|${wynik.file.content.length}`
    let tekst = pamiecNotatek.get(klucz)
    if (!tekst) {
      // 0.1.3: Read ucina duże pliki - Sonnet dostaje cały plik, żeby notatki objęły wszystko
      let calosc = wynik.file.content
      if (wynik.file.numLines < wynik.file.totalLines) {
        try {
          calosc = await $.fs.read(wynik.file.filePath)
        } catch {
          // zostaje ucięty fragment
        }
      }
      const n = await notatki($, wynik.file.filePath, calosc)
      if (!n.isAnswered) return r
      tekst = n.text
      pamiecNotatek.set(klucz, tekst)
      if (pamiecNotatek.size > 50) pamiecNotatek.delete(pamiecNotatek.keys().next().value as string)
    }
    const naglowek = `[input-router: plik ma ${wynik.file.totalLines} linii i ${Math.round(wynik.file.content.length / 1000)} tys. znaków, więc poniżej są notatki ${MODEL_ROUTER}, nie pełna treść${wynik.file.numLines < wynik.file.totalLines ? ' (notatki z całego pliku, choć Read uciął go do ' + wynik.file.numLines + ' linii)' : ''}. Dosłowny fragment: Read z offset i limit (numery linii z notatek). Przed edycją tego pliku zawsze doczytaj potrzebny fragment.]\n\n`
    $.ui.status(`input-router: ${wynik.file.filePath.split(/[\\/]/).pop()} → notatki`)
    return { result: { ...wynik, file: { ...wynik.file, content: naglowek + tekst } } as never }
  } catch {
    return r
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({ name: 'mody-oszczedzajace', description: 'Stan modów oszczędzających; off/on zrzuty|router|reflect|porzadkuj|wyniki|odczyty' })
    } catch {
      // rejestracja komend nie może zatrzymać startu
    }
    try {
      // (h) całość skróconego wyniku - za ToolSearch, więc nie kosztuje tokenów, dopóki model go nie potrzebuje
      await $.tool.register({
        name: NARZ_PELNY,
        description: 'Zwraca pełny wynik polecenia Bash/PowerShell, który mod „wyniki” skrócił (id z dopisku [wyniki: …]). Opcjonalnie od/do: numery linii (od 1).',
        inputSchema: {
          type: 'object',
          properties: { id: { type: 'number' }, od: { type: 'number' }, do: { type: 'number' } },
          required: ['id'],
        },
        isDeferred: true,
        isReadOnly: true,
        searchHint: 'pełny wynik skróconego polecenia mody-oszczedzajace wyniki',
      })
      pelnyGotowy = true
    } catch {
      pelnyGotowy = false // bez narzędzia wyniki nie skraca (patrz wyniki())
    }
    return next(e)
  })

  // (i) odczyty: pamięć czyści kompaktowanie głównej rozmowy oraz /clear, /resume, /rewind
  on('session.compact', async ($, e, next) => {
    if (!e.agentId) odczyty.clear()
    return next(e)
  })
  on('session.load', async ($, e, next) => {
    odczyty.clear()
    return next(e)
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const r = await next(e)
    return (await wyniki($, String(e.command ?? ''), r)) as typeof r
  })
  on('tool.call', { tool: 'PowerShell' }, async ($, e, next) => {
    const r = await next(e)
    return (await wyniki($, String((e as unknown as { command?: string }).command ?? ''), r)) as typeof r
  })

  // (a) zrzuty: pojedyncze wywołanie i paczka akcji (browser_batch); (h) narzędzie pelny_wynik; (i) edycja pliku czyści wpis odczytu
  on('tool.run', { tool: `mcp__mody-oszczedzajace__${NARZ_PELNY}` }, async ($, e) => {
    const we = e as unknown as { id?: number; od?: number; do?: number }
    const p = pelneWyniki.get(Number(we.id))
    let text = 'Tego wyniku nie ma już w pamięci (plugin przeładowano albo wynik jest starszy niż 20 ostatnich). Nie uruchamiaj ponownie poleceń, które coś zmieniają (instalacje, buildy, zapisy); jeśli polecenie jest bezpieczne, uruchom je z przekierowaniem do pliku i przeczytaj fragment.'
    if (p) {
      const linie = p.tekst.split(/\r?\n/)
      const od = Math.max(1, Number(we.od) || 1)
      const dO = Math.min(linie.length, Number(we.do) || linie.length)
      text = `Polecenie: ${p.komenda}\nLinie ${od}-${dO} z ${linie.length}:\n${linie.slice(od - 1, dO).join('\n')}`
    }
    return { result: text, content: [{ type: 'text', text }] } as never // result: tylko tekst/lista (silnik odrzuca obiekt)
  })

  on('tool.call', async ($, e, next) => {
    const narz = String(e.tool)
    if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(narz)) {
      try {
        const we = e as unknown as { file_path?: string; notebook_path?: string }
        const p = we.file_path ?? we.notebook_path
        if (p) odczyty.delete(kluczSciezki(p))
      } catch {
        // obserwator
      }
    }
    let nowe = e
    try {
      const narz = String(e.tool)
      const we = e as unknown as Record<string, unknown>
      if (ZRZUT_NARZ.test(narz) && (await wlaczony($, 'zrzuty'))) {
        nowe = pomniejsz(we as Record<string, unknown>) as typeof e
      } else if (/^mcp__((remote-devices__)?Claude_Browser|claude-in-chrome)__browser_batch$/.test(narz) && Array.isArray(we.actions) && (await wlaczony($, 'zrzuty'))) {
        const akcje = (we.actions as Akcja[]).map(a => (a?.name === 'computer' && a.input ? { ...a, input: pomniejsz(a.input) } : a))
        nowe = { ...we, actions: akcje } as unknown as typeof e
      }
    } catch {
      nowe = e
    }
    return next(nowe)
  })

  // (i) odczyty + (d) input-router - jeden hook na Read: najpierw pamięć odczytów, potem streszczanie
  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const we = e as unknown as { file_path: string; offset?: number; limit?: number; pages?: string; agentId?: string; tool_use_id?: string }
    // subagent ma własny kontekst - ani pamięć odczytów, ani streszczanie
    const calyGlowny = we.offset == null && we.limit == null && we.pages == null && !we.agentId
    let wlOdczyty = false
    if (calyGlowny) {
      try {
        wlOdczyty = await wlaczony($, 'odczyty')
        const info = wlOdczyty ? await odczytZPamieci($, we.file_path, we.tool_use_id) : null
        if (info) {
          $.ui.status(`odczyty: ${we.file_path.split(/[\\/]/).pop()} bez zmian - bez ponownego wysłania`)
          const w = odczyty.get(kluczSciezki(we.file_path)) as Wpis
          return { result: { type: 'text', file: { filePath: we.file_path, content: info, numLines: 1, startLine: 1, totalLines: 1 } } } as never
        }
      } catch {
        // obserwator: błąd = zwykły odczyt
      }
    }
    const r = await next(e)
    const r2 = await routuj($, e, r)
    // zapis do pamięci: tylko pełny, nieucięty odczyt w głównej rozmowie, którego nie zastąpiły notatki routera
    if (calyGlowny && wlOdczyty && r2 !== r) odczyty.delete(kluczSciezki(we.file_path)) // model widział notatki, nie treść
    else if (calyGlowny && wlOdczyty) {
      try {
        const wynik = r.deny === undefined && !r.isError ? (r.result as unknown as { type?: string; file?: Plik & { truncatedByTokenCap?: boolean } } | undefined) : undefined
        const k = kluczSciezki(we.file_path)
        if (wynik?.type === 'text' && wynik.file && !wynik.file.truncatedByTokenCap && wynik.file.numLines >= wynik.file.totalLines && wynik.file.content.length >= ODCZYT_MIN_ZNAKOW) {
          const st = await stanPliku($, we.file_path)
          if (st) odczyty.set(k, { ...st, at: Date.now(), idUzycia: we.tool_use_id, znaki: wynik.file.content.length, linie: wynik.file.totalLines, odmowa: false })
          else odczyty.delete(k)
          if (odczyty.size > 200) odczyty.delete(odczyty.keys().next().value as string)
        } else odczyty.delete(k)
      } catch {
        // obserwator
      }
    }
    return r2
  })


  // (e) Reflect + (g) Uporządkuj - jeden hook (silnik nie pozwala na dwa bez matchera)
  on('prompt.submit', async ($, e, next) => {
    // 0.4.3: tylko wiadomości użytkownika (Enter w aplikacji, telefon/web); powiadomienia zadań, inne sesje,
    // harmonogram, SDK i pluginy idą dalej bez okienka i bez Reflect (to teksty pisane przez Claude/silnik)
    if (e.origin && e.origin.kind !== 'composer' && e.origin.kind !== 'bridge') return next(e)
    const t = e.text.trim()
    if (t === wpisanyPrzezMod.trim() || !wygladaNaProze(t) || !(await wlaczony($, 'porzadkuj'))) return obserwuj($, e.text, () => next(e))
    let wybor = ''
    try {
      wybor = await $.ui.ask('Długa wiadomość - uporządkować ją przed wysłaniem?', {
        options: ['Uporządkuj', 'Wyślij jak jest'],
        header: 'Uporządkuj',
      })
    } catch {
      return obserwuj($, e.text, () => next(e)) // zamknięte okienko albo claude -p: wysyłamy bez zmian
    }
    if (wybor !== 'Uporządkuj') return obserwuj($, e.text, () => next(e))
    try {
      const nowy = await uporzadkuj($, bezWklejki(t))
      if (nowy) {
        wpisanyPrzezMod = nowy
        const f = await $.prompt.fill({ text: nowy })
        if (f.isFilled) {
          $.ui.toast('Uporządkowana wiadomość jest w polu - przejrzyj i naciśnij Enter')
          return { drop: 'Uporządkuj: wiadomość wróciła do pola' }
        }
      }
      $.ui.toast('Uporządkuj: nie udało się - wysyłam wiadomość bez zmian')
    } catch {
      $.ui.toast('Uporządkuj: błąd - wysyłam wiadomość bez zmian')
    }
    return obserwuj($, e.text, () => next(e))
  })


  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const p = await read($, poprawka)
    if (!p || e.props.hasSurvey || e.props.isWorking) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const krotko = p.tekst.length > 70 ? `${p.tekst.slice(0, 70)}…` : p.tekst
    return (
      <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="xs">
        <Text color="subtle" size="footnote">{`💡 Reflect: „${krotko}” - zapamiętać jako stałą zasadę?`}</Text>
        <Button key="reflect-tak" label="Zapamiętaj" onPress={async () => { await update($, poprawka, () => null); await zapiszRegule($, p.tekst) }} />
        <Button key="reflect-nie" label="Nie" onPress={() => update($, poprawka, () => null)} />
      </Box>
    )
  })

  on('command.run', { command: 'mody-oszczedzajace' }, async ($, e) => {
    const [akcja, mod] = e.args.trim().split(/\s+/)
    let wyl = lista<string>(await $.store.get(K_WYL))
    if ((akcja === 'on' || akcja === 'off') && (MODY as readonly string[]).includes(mod ?? '')) {
      wyl = akcja === 'off' ? [...new Set([...wyl, mod as string])] : wyl.filter(x => x !== mod)
      await $.store.set(K_WYL, wyl)
    }
    const opis: Record<Mod, string> = {
      zrzuty: 'zrzuty przeglądarki w skali 0,5',
      router: `input-router: dokumenty ≥ ${PROG_ROUTERA / 1000} tys. znaków → notatki ${MODEL_ROUTER}`,
      reflect: 'Reflect: poprawka → pytanie o stałą zasadę',
      porzadkuj: `Uporządkuj: wiadomość ≥ ${PROG_DLUGA} znaków → pytanie, Sonnet układa i dopytuje`,
      wyniki: `wyniki: udane polecenie Bash/PowerShell ≥ ${WYNIK_MIN_ZNAKOW / 1000} tys. znaków → początek, błędy, ostrzeżenia, koniec (całość: narzędzie ${NARZ_PELNY})`,
      odczyty: 'odczyty: ponowny odczyt niezmienionego pliku → krótka informacja (następny odczyt pełny)',
    }
    return { text: MODY.map(m => `${wyl.includes(m) ? '○ wył.' : '● wł. '} ${m} - ${opis[m]}`).join('\n') + '\nZmiana: /mody-oszczedzajace off|on <nazwa>' }
  })
}
