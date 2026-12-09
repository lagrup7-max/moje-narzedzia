// mody-oszczedzajace 0.1.0 (10.12.2026) - cztery mody oszczędzające tokeny (decyzje użytkownika 09.12, STAN pkt 0):
//  (a) zrzuty: zrzut ekranu z przeglądarki (wbudowanej i Chrome) w skali 0,5 (~1/4 tokenów obrazu), gdy model nie podał skali
//  (d) input-router: duży dokument (≥ 60 tys. znaków) czytany w całości → Sonnet robi notatki, Claude dostaje notatki
//      + wskazówkę, jak doczytać fragment (Read z offset/limit). Kod źródłowy nigdy nie jest streszczany.
//  (e) Reflect: polecenie wyglądające na poprawkę → pod koniec tury pasek pyta „Zapamiętać jako zasadę?”;
//      zapis robi Claude dopiero po kliknięciu, zgodnie z minami (CLAUDE.md tylko z kopią .bak i diffem). Bez modelu.
//  (f) /brain-dump <myśli>: Sonnet porządkuje luźny tekst (zadania, decyzje, pytania, pomysły) i dopisuje do
//      docs/INBOX.md projektu - główny model nie płaci za to ani tokena.
//  (g) Uporządkuj (0.2.0, użytkownik 09.12): długa wiadomość (dyktowana) → po Enterze okienko „Uporządkować?”;
//      tak = Sonnet układa ją w strukturę i zadaje 1-3 pytania z odpowiedziami do kliknięcia, wynik wraca do pola
//      (przeglądasz i wysyłasz Enterem); nie = wiadomość idzie bez zmian.
// Każdy mod da się wyłączyć: /mody-oszczedzajace (lista), /mody-oszczedzajace off zrzuty|router|reflect|dump|porzadkuj.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { Poprawka } from '../types'

const poprawka = atom({ plugin: 'mody-oszczedzajace', key: 'poprawka' } as const, null as Poprawka)

const MODEL_ROUTER = 'claude-sonnet-5-5' // jakość przed oszczędnością (07.12): Sonnet, nie Haiku
const K_WYL = 'wylaczone'
const MODY = ['zrzuty', 'router', 'reflect', 'dump', 'porzadkuj'] as const
type Mod = (typeof MODY)[number]

const PROG_ROUTERA = 30_000 // znaków (~8 tys. tokenów); 0.1.2: Read sam ucina duży plik do ~37 tys. znaków, więc próg 60 tys. nigdy nie działał
// tylko dokumenty do czytania; HTML, JSON, YAML, XML to pliki do edycji albo dane z dokładnymi wartościami - nigdy streszczenia
const DOKUMENTY = /\.(md|markdown|txt|log|csv|tsv|srt|vtt|rst)$/i
// pliki, które agent edytuje: pamięć i konfiguracja projektu, cały docs/ (STAN, plany, audyty, INBOX)
const NIE_RUSZAJ = /(^|[\\/])(CLAUDE|AGENTS|README|CHANGELOG|SKILL|MEMORY)\.md$|(^|[\\/])(docs|\.claude|memory)[\\/]/i
// notatki raz na plik w danej wersji (ścieżka + długość): drugi odczyt nie płaci za Sonnet ponownie
const pamiecNotatek = new Map<string, string>()

// Reflect: zwroty typowe dla poprawki albo stałej prośby (bez modelu - regex, zero kosztu)
// 0.1.1: początek wiadomości ALBO typowy zwrot w dowolnym miejscu (poprawki użytkownika rzadko zaczynają się od „nie”)
const POPRAWKA = /^\s*(nie[,!. ]|nie tak|źle|zle|błąd|to nie|zamiast\b)|\b(zawsze|nigdy|nie rób|nie używaj|nie powinien|nie powinno|przestań|pamiętaj|od teraz|na przyszłość|mówiłem|mówiłam|prosiłem|prosiłam|powinien|powinno|ma być|nie ma być|zrób tak,? żeby|następnym razem|automatycznie)\b/i

// brain dump automatyczny (0.1.1, użytkownik 11.12): długa, luźna wiadomość → Sonnet w tle porządkuje do docs/INBOX.md.
// Wiadomość trafia do Claude bez zmian; pomijane: komendy, kod, wklejki.
const PROG_DUMP = 1500
const wygladaNaProze = (t: string) =>
  t.length >= PROG_DUMP && !t.startsWith('/') && !t.startsWith('Reflect:') && !/```|<pasted_content|<!-- reply/.test(t) &&
  (t.match(/[{};<>=]/g)?.length ?? 0) < t.length / 100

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

// ---------- (f) brain dump ----------
async function brainDump($: EngineInterface, tekst: string): Promise<string> {
  const prompt = `Uporządkuj luźną notatkę użytkownika (dyktowaną lub pisaną w biegu). Po polsku, bez dopisywania faktów.
Dokładnie te sekcje, pomijając puste: "Zadania" (lista - [ ] …), "Decyzje", "Pytania do wyjaśnienia", "Pomysły", "Inne".
Krótko, każda pozycja jednym zdaniem. Bez wstępu i podsumowania.

<notatka>
${tekst.slice(0, 60_000)}
</notatka>`
  const r = await $.model.complete({ model: MODEL_ROUTER, prompt, maxTokens: 2000, timeoutMs: 90_000 })
  if (!r.isAnswered) return `Brain dump: model nie odpowiedział (${r.reason}). Notatka nie została zapisana.`
  const teraz = new Date(await $.clock.now())
  const p = (n: number) => String(n).padStart(2, '0')
  const data = `${teraz.getFullYear()}-${p(teraz.getMonth() + 1)}-${p(teraz.getDate())} ${p(teraz.getHours())}:${p(teraz.getMinutes())}`
  const plik = 'docs/INBOX.md'
  let stare = ''
  try {
    stare = await $.fs.read(plik)
  } catch {
    stare = '# INBOX\n\nNotatki z /brain-dump (porządkuje Sonnet). Przejrzyj i przenieś do STAN.md albo skasuj.\n'
  }
  const wpis = `\n## ${data}\n\n${r.text.trim()}\n`
  await $.fs.write(plik, `${stare.replace(/\s*$/, '\n')}${wpis}`)
  return `Zapisano w ${plik}:\n${wpis}`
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

// (e) Reflect i (f) brain dump: tylko obserwują wysyłaną wiadomość
async function obserwuj<T>($: EngineInterface, tekst: string, dalej: () => Promise<T>): Promise<T> {
    try {
      const t = tekst.trim()
      if (wygladaNaProze(t) && (await wlaczony($, 'dump'))) {
        $.ui.status('Brain dump: Sonnet porządkuje wiadomość do docs/INBOX.md')
        void brainDump($, t)
          .then(w => $.ui.toast(w.startsWith('Zapisano') ? 'Brain dump: długa wiadomość uporządkowana w docs/INBOX.md' : w))
          .catch(() => $.ui.toast('Brain dump: nie udało się zapisać'))
      }
      const zwykly = t.length >= 8 && t.length <= 1500 && !t.startsWith('/') && !t.startsWith('Reflect:')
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({ name: 'brain-dump', description: 'Luźne myśli → Sonnet porządkuje → docs/INBOX.md (bez kosztu głównego modelu)' })
      await $.command.register({ name: 'mody-oszczedzajace', description: 'Stan modów oszczędzających; off/on zrzuty|router|reflect|dump' })
    } catch {
      // rejestracja komend nie może zatrzymać startu
    }
    return next(e)
  })

  // (a) zrzuty: pojedyncze wywołanie i paczka akcji (browser_batch)
  on('tool.call', async ($, e, next) => {
    let nowe = e
    try {
      const narz = String(e.tool)
      const we = e as unknown as Record<string, unknown>
      if (ZRZUT_NARZ.test(narz) && (await wlaczony($, 'zrzuty'))) {
        nowe = pomniejsz(we) as typeof e
      } else if (/^mcp__((remote-devices__)?Claude_Browser|claude-in-chrome)__browser_batch$/.test(narz) && Array.isArray(we.actions) && (await wlaczony($, 'zrzuty'))) {
        const akcje = (we.actions as Akcja[]).map(a => (a?.name === 'computer' && a.input ? { ...a, input: pomniejsz(a.input) } : a))
        nowe = { ...we, actions: akcje } as unknown as typeof e
      }
    } catch {
      nowe = e
    }
    return next(nowe)
  })

  // (d) input-router: tylko Read całego dużego dokumentu
  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const r = await next(e)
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
  })

  // (e) Reflect + (f) brain dump + (g) Uporządkuj - jeden hook (silnik nie pozwala na dwa bez matchera)
  on('prompt.submit', async ($, e, next) => {
    const t = e.text.trim()
    if (e.origin?.kind === 'plugin' || t === wpisanyPrzezMod.trim() || !wygladaNaProze(t) || !(await wlaczony($, 'porzadkuj'))) return obserwuj($, e.text, () => next(e))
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
      const nowy = await uporzadkuj($, t)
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

  on('command.run', { command: 'brain-dump' }, async ($, e) => {
    const tekst = e.args.trim()
    if (!tekst) return { text: 'Użycie: /brain-dump <luźne myśli, choćby chaotyczne>. Sonnet je uporządkuje i dopisze do docs/INBOX.md.' }
    if (!(await wlaczony($, 'dump'))) return { text: 'Brain dump jest wyłączony: /mody-oszczedzajace on dump' }
    try {
      return { text: await brainDump($, tekst) }
    } catch (err) {
      return { text: `Brain dump: błąd zapisu (${String(err).slice(0, 200)})` }
    }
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
      dump: '/brain-dump → docs/INBOX.md',
      porzadkuj: `Uporządkuj: wiadomość ≥ ${PROG_DUMP} znaków → pytanie, Sonnet układa i dopytuje`,
    }
    return { text: MODY.map(m => `${wyl.includes(m) ? '○ wył.' : '● wł. '} ${m} - ${opis[m]}`).join('\n') + '\nZmiana: /mody-oszczedzajace off|on <nazwa>' }
  })
}
