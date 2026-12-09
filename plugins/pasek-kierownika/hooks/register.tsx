// pasek-kierownika — karta nad polem wpisywania (aplikacja desktopowa), na wzór paska z filmu R. Szewczyka:
// linia 1 (jeden tekst, zawija się jak zdanie): gałąź · N pyt. czas $sesja %5h · $ostatniej odpowiedzi (tokeny ważone stawkami) ca (odczyt cache), in, za (zapis cache), out · C trafienia cache (projekt i model usunięte 09.12 - widać je w aplikacji)
// linia 2 (obramowane pigułki, odstęp rzędów 0,45 kratki): pasek kontekstu (pełny przy 40% okna = 400k przy 1M; żółty od 25%, pomarańczowy od 35%, czerwony od 40%) + (% okna) + tokeny/okno / 5h / 7d z resetem / cache (minuty do wygaśnięcia) - kolor dopiero przy progu
// linia 3 (odstęp rzędów 1,3 kratki: przycisk jest rysowany wyżej niż jego miejsce w układzie, „xs” znika): Progress (·N = subagenci w pracy, żółte „zgoda” = któryś czeka na Twoją zgodę; panel: etap z STAN.md + na końcu tabelka Postępu) · Tools · Explain · End? · /end (świeci od 40%) · /clear · Continue · Do it
// Liczniki = zero tokenów. Explain: Haiku dostaje tylko polecenie, czynności i odpowiedź (historia + poznane słowa w $.store).
// End?: wysyła pytanie, czy można od razu /clear, czy najpierw /end (odpowiedź = rekomendacja, bez zmian w plikach).
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { AgentKarta, Agenci, Etap, H5Sesja, Liczniki, Naglowek, Odczyt, Paragon, Plik, Puls, Rozwin, Stan, Wpis, Zgoda } from '../types'

const PANEL_W = 'pasek-kierownika-wyjasnij'
const PANEL_E = 'pasek-kierownika-etap'
const MODEL_TANI = 'claude-haiku-5-5'
const PROG_END = 40
// /clear kasuje tylko rozmowę (pliki zostają), więc pytanie brzmi: czy coś z rozmowy nie trafiło jeszcze do pliku stanu.
const PYTANIE_END =
  'End? Czy mogę zamknąć tę sesję, wpisując od razu /clear, tak żeby nic się nie straciło? ' +
  '/clear kasuje tylko rozmowę - pliki zostają. Sprawdź więc, czy w tej rozmowie są decyzje, ustalenia, ' +
  'następne kroki albo otwarte sprawy, których nie ma jeszcze w docs/STAN.md lub docs/przekaz.md ' +
  '(także praca wykonana po ostatnim /end; gdy projekt nie ma pliku stanu, oceń, czy coś warto zapisać). ' +
  'Odpowiedz w 1-2 linijkach: „najpierw /end, potem /clear” albo „możesz od razu /clear” ' +
  'i co dokładnie by przepadło. Niczego nie zapisuj ani nie zmieniaj.'
// Do it: zgoda na jeden krok z ostatniej odpowiedzi (nie ogólna); logowanie, hasło, płatność i okienka zgody zostają u użytkownika.
const ZROB_TO =
  'Zrób to za mnie: zgadzam się, żebyś sam wykonał krok, o który prosisz mnie w ostatniej odpowiedzi ' +
  '(np. wejście na stronę i sprawdzenie czegoś), swoimi narzędziami. Jeśli część wymaga mojego logowania, ' +
  'hasła, płatności albo zgody w okienku - zrób resztę i powiedz krótko, co zostało dla mnie.'
const NIEBIESKI = '#4c6ef5'
const ZIELONY = '#3fb950'
// Sesja: progi niższe niż przy limitach - cel to sesja do 40% kontekstu (od 40% świeci też Koniec).
const SESJA_ZOLTY = 25
const SESJA_POMARANCZ = 35
const ZOLTY = '#e3b341'
const POMARANCZ = '#f0883e'
const K_HISTORIA = 'historia-wyjasnien'
const K_SLOWA = 'poznane-slowa'
const K_PULS = 'puls-sesji' // Inne czaty: ostatnie 8 sesji z paskiem (wspólny store konta)

const liczniki = atom({ plugin: 'pasek-kierownika', key: 'liczniki' } as const, null as Liczniki | null)
const naglowek = atom({ plugin: 'pasek-kierownika', key: 'naglowek' } as const, null as Naglowek | null)
const tik = atom({ plugin: 'pasek-kierownika', key: 'tik' } as const, 0)
const polecenie = atom({ plugin: 'pasek-kierownika', key: 'polecenie' } as const, '')
const akcje = atom({ plugin: 'pasek-kierownika', key: 'akcje' } as const, [] as string[])
const odpowiedz = atom({ plugin: 'pasek-kierownika', key: 'odpowiedz' } as const, '')
const wyjasnienie = atom({ plugin: 'pasek-kierownika', key: 'wyjasnienie' } as const, { kind: 'pusto', tekst: '' } as Stan)
const historia = atom({ plugin: 'pasek-kierownika', key: 'historia' } as const, [] as Wpis[])
const ogladany = atom({ plugin: 'pasek-kierownika', key: 'ogladany' } as const, 0)
const etap = atom({ plugin: 'pasek-kierownika', key: 'etap' } as const, null as Etap | null)
const h5sesja = atom({ plugin: 'pasek-kierownika', key: 'h5sesja' } as const, null as H5Sesja | null)
const agenci = atom({ plugin: 'pasek-kierownika', key: 'agenci' } as const, { aktywne: 0, czekaja: [] } as Agenci)
const karty = atom({ plugin: 'pasek-kierownika', key: 'karty' } as const, [] as AgentKarta[])
const paragony = atom({ plugin: 'pasek-kierownika', key: 'paragony' } as const, [] as Paragon[])
const tura = atom({ plugin: 'pasek-kierownika', key: 'tura' } as const, null as Paragon | null)
const zgody = atom({ plugin: 'pasek-kierownika', key: 'zgody' } as const, [] as Zgoda[])
const pliki = atom({ plugin: 'pasek-kierownika', key: 'pliki' } as const, [] as Plik[])
const MAKS = 30
const EDYCJA = /^(Edit|Write|NotebookEdit|MultiEdit)$/

const ZMIENIA = /^(Bash|PowerShell|Edit|Write|NotebookEdit|MultiEdit)$/

const FORMAT = `Odpowiedz po polsku, prostym językiem, dla osoby bez doświadczenia w programowaniu. Dokładnie te nagłówki:
CO SIĘ STAŁO — jedno krótkie zdanie.
KROKI — 3 do 5 punktów (•), każdy jedno proste zdanie; gdy jest techniczne słowo, daj je w nawiasie po prostym opisie, np. „Wysłałem pracę na GitHub (push)”. Najwyżej jedno takie słowo na punkt.
CZY MUSZĘ COŚ ZROBIĆ? — jedna linia: tak/nie i co.
SŁOWA DO ZAPAMIĘTANIA — 1–3 nowe terminy z nawiasów, każdy w osobnej linii: termin — co znaczy po ludzku.
Bez emoji, do 150 słów, tylko to, co naprawdę się wydarzyło.`

// ---------- pomocnicze ----------
function czas(ms: number): string {
  if (ms <= 0) return 'teraz'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const min = Math.round(s / 60)
  if (min < 60) return `${min}m`
  const godz = Math.floor(min / 60)
  if (godz < 24) return `${godz}h ${min % 60}m`
  return `${Math.floor(godz / 24)}d ${godz % 24}h`
}
function tys(n: number | null): string {
  if (n == null) return '?'
  return n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`
}
function kolor(pct: number | null, ostrzez: number, alarm: number): string {
  if (pct == null) return 'inactive'
  if (pct >= alarm) return 'error'
  if (pct >= ostrzez) return 'warning'
  return NIEBIESKI
}
function kolorSesji(pct: number | null): string {
  if (pct == null) return 'inactive'
  if (pct >= PROG_END) return 'error'
  if (pct >= SESJA_POMARANCZ) return POMARANCZ
  if (pct >= SESJA_ZOLTY) return ZOLTY
  return NIEBIESKI
}
const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

// ---------- 5h zużyte przez tę sesję ----------
// percentUsed dotyczy całego konta: równoległe sesje i claude.ai w tym samym oknie też się wliczą.
// Pierwszy odczyt jest dopiero po pierwszej odpowiedzi, więc pierwsza tura nie jest liczona.
const NOWE_OKNO = 30 * 60_000
function h5Dalej(s: H5Sesja | null, od: number, pct: number, resetIso: string | null): H5Sesja {
  const reset = resetIso ? Date.parse(resetIso) || 0 : 0
  if (!s || s.od !== od) return { od, start: pct, reset, zebrane: 0, ostatni: pct }
  // okno 5h zresetowało się w trakcie sesji: zapamiętaj zużycie ze starego, nowe liczy się od 0
  if ((s.reset > 0 && reset - s.reset > NOWE_OKNO) || pct < s.ostatni - 0.5) {
    return { od, start: 0, reset, zebrane: s.zebrane + Math.max(0, s.ostatni - s.start), ostatni: pct }
  }
  return { ...s, reset: reset || s.reset, ostatni: pct }
}
function zuzyte5h(s: H5Sesja): string {
  const x = s.zebrane + Math.max(0, s.ostatni - s.start)
  if (x <= 0) return '0%'
  return x < 1 ? '<1%' : `${Math.round(x)}%`
}

// ---------- cache ----------
// Czas wygaśnięcia i długość (1 h na planie, 5 min przy płatnym użyciu ponad limit) podaje sam Claude Code
// ($.session.usage().promptCache). Każde zapytanie modelu przesuwa wygaśnięcie, więc odczyt po każdym kroku.
// Wyświetlanie: pełne minuty w dół (nigdy nie zawyża), poniżej minuty „<1 min”.
function odliczanie(ms: number): string {
  if (ms <= 0) return 'wygasł'
  if (ms < 60_000) return '<1 min'
  return `${Math.floor(ms / 60_000)} min`
}
type PC = { expiresAt?: number; ttl: '5m' | '1h' } | undefined
let alarmCache: { cancel: () => void } | undefined
async function zapiszCache($: EngineInterface, pc: PC) {
  if (!pc) return
  await update($, liczniki, l => (l ? { ...l, cacheWygasa: pc.expiresAt ?? null, cacheTtl: pc.ttl === '5m' ? 5 * 60_000 : 60 * 60_000 } : l))
  alarmCache?.cancel() // przerysuj dokładnie w chwili wygaśnięcia
  const zostalo = (pc.expiresAt ?? 0) - (await $.clock.now())
  if (zostalo > 0) alarmCache = $.clock.after(zostalo + 500, () => void update($, tik, n => n + 1))
}

// ---------- dane ----------
async function odswiez($: EngineInterface) {
  try {
    const u = await $.session.usage()
    const okno = (k: string) => u.rateLimits.find(r => r.kind === k)
    const h5 = okno('five_hour')
    const tydz = okno('seven_day')
    const l: Liczniki = {
      ctxPct: u.context.percent ?? null,
      ctxTok: u.context.tokens ?? null,
      ctxOkno: u.context.window,
      h5Pct: h5 ? h5.percentUsed : null,
      h5Reset: h5?.resetsAt ?? null,
      tydzPct: tydz ? tydz.percentUsed : null,
      tydzReset: tydz?.resetsAt ?? null,
      koszt: u.cost?.usd ?? null,
      start: u.startedAt,
      cacheWygasa: u.promptCache?.expiresAt ?? null,
      cacheTtl: u.promptCache?.ttl === '5m' ? 5 * 60_000 : 60 * 60_000,
    }
    const byl = (await read($, liczniki))?.ctxPct ?? 0
    await update($, liczniki, () => l)
    const p5 = l.h5Pct
    if (p5 != null) await update($, h5sesja, s => h5Dalej(s, u.startedAt, p5, l.h5Reset))
    await zapiszCache($, u.promptCache)
    if (byl < PROG_END && (l.ctxPct ?? 0) >= PROG_END) {
      $.ui.toast(`Kontekst ${Math.round(l.ctxPct ?? 0)}% — czas na End: zapisz stan i zrób /clear`)
    }
  } catch {
    // brak danych = „?”
  }
}

async function odswiezNaglowek($: EngineInterface, zmiana: Partial<Naglowek> = {}) {
  const stary = await read($, naglowek)
  let projekt = stary?.projekt ?? ''
  let galaz = stary?.galaz ?? null
  if (!stary) {
    const cwd = await $.session.cwd()
    projekt = cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? cwd
    try {
      const r = await $.process.run(['git', 'branch', '--show-current'], { cwd })
      galaz = r.exitCode === 0 && r.stdout.trim() ? r.stdout.trim() : null
    } catch {
      galaz = null
    }
  }
  let model = stary?.model ?? ''
  try {
    model = (await $.session.model()).replace(/^claude-/, '')
  } catch {}
  const n: Naglowek = {
    projekt,
    galaz,
    model,
    polecen: stary?.polecen ?? 0,
    ostatnia: stary?.ostatnia ?? null,
    trafienia: stary?.trafienia ?? null,
    tokOdczyt: stary?.tokOdczyt ?? 0,
    ost: stary?.ost ?? null,
    tokZapis: stary?.tokZapis ?? 0,
    tokIn: stary?.tokIn ?? 0,
    tokOut: stary?.tokOut ?? 0,
    ...zmiana,
  }
  await update($, naglowek, () => n)
}

// tokeny tury: odczyt cache, zapis cache, wejście bez cache i wyjście, suma po wszystkich wywołaniach modelu w turze
function tokenyZ(wynik: unknown): { todc: number; tzap: number; tin: number; tout: number } {
  const u = (wynik as { usage?: unknown })?.usage
  const wpisy = (Array.isArray(u) ? u : u ? [u] : []) as {
    input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number
  }[]
  let todc = 0
  let tzap = 0
  let tin = 0
  let tout = 0
  for (const w of wpisy) {
    todc += w.cache_read_input_tokens ?? 0
    tzap += w.cache_creation_input_tokens ?? 0
    tin += w.input_tokens ?? 0
    tout += w.output_tokens ?? 0
  }
  return { todc, tzap, tin, tout }
}

// ceny API $ za 1M tokenów (cennik Anthropic, stan 2026-11-03): wejście, wyjście, odczyt cache.
// Zapis cache = wejście × 1,25 (cache 5 min) albo × 2 (1 h). Nieznany model → stawki Opus 5.5.
const CENY: [string, { in: number; out: number; odc: number }][] = [
  ['fable-5-2', { in: 8, out: 40, odc: 0.2 }],
  ['mythos-5-2', { in: 8, out: 40, odc: 0.2 }],
  ['fable-5', { in: 10, out: 50, odc: 1 }],
  ['mythos-5', { in: 10, out: 50, odc: 1 }],
  ['opus-5-5', { in: 4, out: 20, odc: 0.2 }],
  ['opus', { in: 5, out: 25, odc: 0.5 }],
  ['sonnet-5-5', { in: 2, out: 10, odc: 0.1 }],
  ['sonnet-5', { in: 2, out: 10, odc: 0.2 }],
  ['sonnet', { in: 3, out: 15, odc: 0.3 }],
  ['haiku-5-5', { in: 0.1, out: 0.5, odc: 0.01 }],
  ['haiku', { in: 1, out: 5, odc: 0.1 }],
]
function cenyModelu(model: string): { in: number; out: number; odc: number } {
  return CENY.find(([k]) => model.includes(k))?.[1] ?? { in: 4, out: 20, odc: 0.2 }
}
// jedno miejsce po przecinku dla tysięcy poniżej 100k (42.3k), reszta jak tok()
function tokD(n: number): string {
  return n >= 1e3 && n < 1e5 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k` : tok(n)
}

function tok(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`
}

function prompty(n: number): string {
  const r = n % 10
  const s = n % 100
  return n === 1 ? 'prompt' : r >= 2 && r <= 4 && (s < 12 || s > 14) ? 'prompty' : 'promptów'
}

function trafieniaZ(wynik: unknown): number | null {
  const u = (wynik as { usage?: unknown })?.usage
  const ost = (Array.isArray(u) ? u[u.length - 1] : u) as
    | { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
    | undefined
  if (!ost) return null
  const czyt = ost.cache_read_input_tokens ?? 0
  const suma = czyt + (ost.input_tokens ?? 0) + (ost.cache_creation_input_tokens ?? 0)
  return suma > 0 ? Math.round((czyt / suma) * 100) : null
}

function przeczytajEtap(tekst: string, plik: string): Etap {
  const faza = tekst.match(/\*\*Faza:\*\*\s*(.+)/)?.[1] ?? tekst.match(/^faza:\s*(.+)$/m)?.[1] ?? 'nie podano'
  let nastepny = tekst.match(/^nast[eę]pny_krok:\s*(.+)$/m)?.[1] ?? ''
  const decyzje: string[] = []
  let sekcja = ''
  for (const l of tekst.split(/\r?\n/)) {
    const nag = l.match(/^#+\s*(.+)/)
    if (nag) {
      sekcja = (nag[1] ?? '').toLowerCase()
      continue
    }
    const punkt = l.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)/)?.[1] // punkty z myślnikiem albo numerowane („1.”, „2)”)
    if (!punkt) continue
    if (!nastepny && sekcja.startsWith('następny krok')) nastepny = punkt
    if (sekcja.startsWith('decyzje') && decyzje.length < 5) decyzje.push(punkt)
  }
  const cel = tekst.match(/\*\*Cel:\*\*\s*(.+)/)?.[1]?.trim()
  const statusy: { element: string; status: string }[] = []
  let wTabeli = false
  for (const l of tekst.split(/\r?\n/)) {
    if (/^#+\s*Statusy/i.test(l)) { wTabeli = true; continue }
    if (wTabeli && /^#/.test(l)) break
    if (!wTabeli || !l.startsWith('|')) continue
    const k = l.split('|').slice(1, -1).map(x => x.replace(/`/g, '').trim())
    if (k.length < 2 || k[0] === 'Element' || /^-+$/.test(k[0] ?? '')) continue
    statusy.push({ element: k[0] ?? '', status: k[1] ?? '' })
  }
  return { faza: faza.replace(/\*\*/g, '').trim(), nastepny: nastepny.replace(/\*\*/g, '').trim() || 'nie podano', decyzje, plik, cel, statusy }
}

async function odswiezEtap($: EngineInterface) {
  try {
    const cwd = await $.session.cwd()
    for (const rel of ['docs/STAN.md', 'STAN.md']) {
      const sciezka = `${cwd}/${rel}`
      if (await $.fs.exists(sciezka)) {
        const tekst = String(await $.fs.read(sciezka))
        await update($, etap, () => przeczytajEtap(tekst, rel))
        return
      }
    }
  } catch {}
  // Zapas: $.fs nie sięga na D: (laptop) - wtedy czyta Python. W chmurze $.fs działa i tu nie dochodzi.
  try {
    const cwd = await $.session.cwd()
    const f = await folderPluginu($)
    const kod = 'import sys,pathlib\nfor r in ("docs/STAN.md","STAN.md"):\n p=pathlib.Path(sys.argv[1],r)\n if p.is_file():\n  print(r);print(p.read_text(encoding="utf-8"));break'
    const w = await $.process.run([f.python, '-I', '-X', 'utf8', '-c', kod, cwd], { cwd, timeoutMs: 15_000 })
    const [rel, ...reszta] = (w.stdout ?? '').split(/\r?\n/)
    if (w.exitCode === 0 && rel && reszta.length) {
      await update($, etap, () => przeczytajEtap(reszta.join('\n'), rel))
      return
    }
  } catch {}
  await update($, etap, () => null)
}

// ---------- diagnostyka i komendy ----------
// Diagnostyka tylko do dziennika debugowania (claude --debug), bez plików.
async function dziennik($: EngineInterface, s: string) {
  $.ui.log(`pasek-kierownika: ${s}`)
}
// Skill pluginu ma nazwę z przedrostkiem (rdzen:end); próbujemy po kolei.
async function uruchom($: EngineInterface, nazwy: string[]) {
  for (const command of nazwy) {
    try {
      const wynik = await $.command.run({ command })
      await dziennik($, `komenda ok: ${command} -> ${JSON.stringify(wynik).slice(0, 300)}`)
      return
    } catch (err) {
      await dziennik($, `komenda ${command}: ${String(err).slice(0, 200)}`)
    }
  }
  // odmowa (np. po Stop): komenda w pole pod nazwą, którą ta sesja zna (w chmurze tylko rdzen:end)
  let nazwa = nazwy[0] ?? ''
  try {
    const znane = new Set((await $.command.list()).map(c => c.name))
    nazwa = nazwy.find(n => znane.has(n)) ?? nazwa
  } catch {}
  await doPola($, `/${nazwa}`)
}

// Przycisk: praca zaczęta wprost w naciśnięciu bywa przerywana, gdy naciśnięcie się kończy (stąd „przycisk nie czeka >10 s”).
// $.clock.after uruchamia ją w osobnym wywołaniu, które trwa do końca komendy (mechanizm z moda skins, analiza modów rozdz. 7 pkt 8).
function poKliknieciu($: EngineInterface, praca: () => Promise<unknown>) {
  $.clock.after(1, () => praca().catch(err => dziennik($, `przycisk: ${String(err).slice(0, 200)}`)))
}

// ---------- subagenci (licznik przy przycisku Progress, zero tokenów) ----------
// Lista z silnika ($.agent.list), nie liczenie zdarzeń: odporna na zgubione zdarzenie i przeładowanie moda.
const W_PRACY = new Set(['pending', 'running', 'waiting'])
let liczeAgentow = false
// ostatnie narzędzie każdego subagenta (tool.call bywa przed pierwszą kartą z $.agent.list)
const narzedzieAgenta = new Map<string, string>()
let ponownieAgentow = false
async function odswiezAgentow($: EngineInterface): Promise<void> {
  if (liczeAgentow) {
    ponownieAgentow = true
    return
  }
  liczeAgentow = true
  try {
    const wszyscy = await $.agent.list()
    const wPracy = wszyscy.filter(a => W_PRACY.has(a.status))
    const ids = new Set(wPracy.map(a => a.id))
    await update($, agenci, s => {
      const czekaja = s.czekaja.filter(id => ids.has(id))
      return s.aktywne === wPracy.length && czekaja.length === s.czekaja.length ? s : { aktywne: wPracy.length, czekaja }
    })
    const ag = await read($, agenci)
    // karty do panelu Progress: stan z listy silnika, bieżące narzędzie z tool.call, czas od pierwszego zobaczenia
    const teraz = await $.clock.now()
    await update($, karty, stare => {
      const nowe = wszyscy.slice(-MAKS).map((a): AgentKarta => {
        const s = stare.find(k => k.id === a.id)
        const stan = stanAgenta(a.status, ag.czekaja.includes(a.id))
        const koniec = stan === 'gotowy' || stan === 'błąd' ? (s?.koniec ?? teraz) : null
        return { id: a.id, opis: (a.description || '').slice(0, 120), typ: a.type, stan, narzedzie: narzedzieAgenta.get(a.id) ?? s?.narzedzie ?? '', od: s?.od ?? teraz, koniec }
      })
      return JSON.stringify(nowe) === JSON.stringify(stare) ? stare : nowe
    })
  } catch (err) {
    await dziennik($, `agenci: ${String(err).slice(0, 200)}`)
  } finally {
    liczeAgentow = false
  }
  if (ponownieAgentow) {
    ponownieAgentow = false
    await odswiezAgentow($)
  }
}

// ---------- Progress rdzeń: subagenci, historia tur, zgody (tylko obserwacja zdarzeń, zero tokenów) ----------
function stanAgenta(status: string, czekaNaZgode: boolean): AgentKarta['stan'] {
  if (czekaNaZgode || status === 'waiting') return 'czeka'
  if (status === 'pending' || status === 'running') return 'działa'
  if (status === 'failed' || status === 'killed') return 'błąd'
  return 'gotowy'
}
// Klucze i tokeny nie trafiają do panelu: znane przedrostki, „Bearer …”, „token=…”, długie ciągi losowych znaków.
function maskuj(t: string): string {
  return t
    .replace(/\b(sk-|sk_|ghp_|gho_|ghs_|github_pat_|xox[abprs]-|AKIA|AIza|glpat-|npm_)[A-Za-z0-9_\-]{6,}/g, '$1***')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/=\-]{8,}/gi, '$1 ***')
    .replace(/((?:token|key|secret|password|passwd|haslo|hasło|apikey|api_key)\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***')
    .replace(/[A-Za-z0-9+\/_\-]{32,}={0,2}/g, '***')
}
function opisNarzedzia(tool: string, wejscie: unknown): string {
  const x = (wejscie ?? {}) as { command?: unknown; file_path?: unknown; url?: unknown; pattern?: unknown; description?: unknown }
  const szczegol = x.command ?? x.file_path ?? x.url ?? x.pattern ?? x.description
  return szczegol == null ? '' : maskuj(String(szczegol).replace(/\s+/g, ' ')).slice(0, 140)
}
function zrodloZgody(v: { decision: string; rule?: string; hook?: string; setting?: string }): string {
  if (v.decision === 'deny') return v.rule ? `odmowa: reguła ${v.rule}` : v.hook ? `odmowa: hook ${v.hook}` : 'odmowa'
  if (v.decision === 'ask') return v.hook ? `hook ${v.hook} pyta Ciebie` : 'klasyfikator Auto albo okienko'
  if (v.rule) return `reguła ${v.rule}`
  if (v.hook) return `hook ${v.hook}`
  if (v.setting) return `ustawienie ${v.setting}`
  return 'tryb sesji'
}
async function liczTure($: EngineInterface, zmiana: (p: Paragon) => Paragon) {
  await update($, tura, p => (p ? zmiana(p) : p))
}


// /clear: wpisuje /clear w pole (Enter naciska użytkownik - /clear kasuje rozmowę).
async function wpisz($: EngineInterface, tekst: string) {
  const r = await $.prompt.fill({ text: tekst })
  if (!r.isFilled) $.ui.toast(`Wpisz ręcznie: ${tekst}`)
}
// Po Stop silnik nie przyjmuje wejścia od modów, aż człowiek coś wpisze: command.run odmawia,
// prompt.submit zwraca { drop } bez błędu. Wtedy tekst idzie w pole - Enter użytkownika wysyła go i zdejmuje blokadę.
async function doPola($: EngineInterface, tekst: string) {
  const r = await $.prompt.fill({ text: tekst })
  $.ui.toast(r.isFilled ? 'Pasek nie mógł wysłać sam (np. po Stop) - tekst jest w polu, naciśnij Enter' : `Wpisz ręcznie: ${tekst}`)
}
// Continue: wysyła „Działamy dalej” jak wpisane przez użytkownika.
async function wyslij($: EngineInterface, tekst: string) {
  try {
    const r = await $.prompt.submit({ text: tekst, asUser: true })
    if (r.drop === undefined) return
    await dziennik($, `submit odrzucony: ${String(r.drop).slice(0, 200)}`)
  } catch (err) {
    await dziennik($, `submit: ${String(err).slice(0, 200)}`)
  }
  await doPola($, tekst)
}

// ---------- folder pluginu (dane i skrypty z pluginu, nie z dysku D - działa też w chmurze) ----------
// Windows: „python” (python3 bywa atrapą ze Sklepu), Linux/Mac: „python3”.
let folder: { root: string; python: string } | null = null
async function folderPluginu($: EngineInterface) {
  if (folder) return folder
  const root = (await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT ?? ''
  if (!root) throw new Error('brak CLAUDE_PLUGIN_ROOT')
  const windows = /^[A-Za-z]:/.test(root) || root.includes('\\')
  folder = { root: root.replace(/\\/g, '/'), python: windows ? 'python' : 'python3' }
  return folder
}

// ---------- Tools (kopia KATALOG.md z rdzen w dane/, zero tokenów) ----------
const PANEL_N = 'pasek-kierownika-narzedzia'
const KATALOG_W_PLUGINIE = 'dane/KATALOG.md' // kopia plugins/rdzen/skills/narzedzia/KATALOG.md (identyczność: kontrola_repo.py)
type Pozycja = { nazwa: string; coRobi: string; kiedy: string; gdzie: string[] }
const czysc = (t: string) => t.replace(/`/g, '').replace(/\*\*/g, '').trim()
function przeczytajKatalog(tekst: string) {
  const narzedzia: Pozycja[] = []
  const plany: { nazwa: string; opis: string }[] = []
  let sekcja = ''
  for (const l of tekst.split(/\r?\n/)) {
    const nag = l.match(/^##\s*(.+)/)
    if (nag) { sekcja = (nag[1] ?? '').toLowerCase(); continue }
    if (l.startsWith('|') && !sekcja) {
      const k = l.split('|').slice(1, -1).map(czysc)
      if (k.length < 5 || k[0] === 'Narzędzie' || /^-+$/.test(k[0] ?? '')) continue
      const gdzie = ['L', 'C', 'X'].filter(g => (k[4] ?? '').split(/[\s(),]+/).includes(g))
      narzedzia.push({ nazwa: k[0] ?? '', coRobi: k[2] ?? '', kiedy: k[3] ?? '', gdzie })
    }
    const punkt = l.match(/^\s*-\s+(.+)/)?.[1]
    if (punkt && sekcja.startsWith('planowane')) {
      const [n, ...r] = czysc(punkt).split(':')
      plany.push({ nazwa: (n ?? '').trim(), opis: r.join(':').trim() })
    }
  }
  return { narzedzia, plany }
}
const MIEJSCA: Record<string, { tekst: string; kolor: string }> = {
  L: { tekst: 'laptop', kolor: '#4c6ef5' },
  C: { tekst: 'chmura', kolor: '#3fb950' },
  X: { tekst: 'Codex', kolor: '#a371f7' },
}


// ---------- wygląd paneli ----------
const KOL = { niebieski: '#58a6ff', zolty: '#e3b341', rozowy: '#f778ba', zielony: '#3fb950', akcent: '#7c8cff', szary: '#8b949e' }
function kolorStatusu(st: string): string {
  const s = st.toLowerCase()
  if (/gotowe|wdrożone|zrobione/.test(s)) return KOL.zielony
  if (/test|w toku|w trakcie/.test(s)) return KOL.zolty
  if (/czeka/.test(s)) return KOL.niebieski
  return KOL.szary
}
// Słowa w nawiasach i `kodzie` wyróżnione kolorem, jak w „Explain it”.
type TextEl = ReturnType<EngineInterface['ui']['resolve']>['Text']
function akcentuj(T: TextEl, tekst: string): RenderChildren[] {
  return tekst.split(/(\([^()]{1,60}\)|`[^`]{1,60}`)/).map((kaw, n) => {
    if (/^\(.*\)$/.test(kaw)) return [<T key={`a${n}`}>(</T>, <T key={`b${n}`} color={KOL.akcent} weight="semibold">{kaw.slice(1, -1)}</T>, <T key={`c${n}`}>)</T>]
    if (/^`.*`$/.test(kaw)) return <T key={`a${n}`} color={KOL.akcent} weight="semibold">{kaw.slice(1, -1)}</T>
    return kaw
  })
}
type Czesci = { co: string; kroki: string[]; musze: string; slowa: { termin: string; znaczy: string }[]; inne: string }
function rozbierz(tekst: string): Czesci {
  const c: Czesci = { co: '', kroki: [], musze: '', slowa: [], inne: '' }
  let gdzie: 'inne' | 'co' | 'kroki' | 'musze' | 'slowa' = 'inne'
  for (const sur of tekst.split(/\r?\n/)) {
    let l = sur.replace(/\*\*/g, '').replace(/^#+\s*/, '').trim()
    if (!l) continue
    const nag = l.match(/^(CO SIĘ STAŁO|KROKI|CZY MUSZĘ COŚ ZROBIĆ\??|SŁOWA DO ZAPAMIĘTANIA)\s*[:—–-]?\s*(.*)$/i)
    if (nag) {
      const n = (nag[1] ?? '').toUpperCase()
      gdzie = n.startsWith('CO') ? 'co' : n.startsWith('KROKI') ? 'kroki' : n.startsWith('CZY') ? 'musze' : 'slowa'
      l = (nag[2] ?? '').trim()
      if (!l) continue
    }
    const bez = l.replace(/^[•*\-–]\s*/, '')
    if (gdzie === 'kroki') c.kroki.push(bez)
    else if (gdzie === 'slowa') {
      const [termin, ...r] = bez.split(/\s[—–-]\s/)
      c.slowa.push({ termin: (termin ?? '').trim(), znaczy: r.join(' - ').trim() })
    } else if (gdzie === 'co') c.co += (c.co ? ' ' : '') + bez
    else if (gdzie === 'musze') c.musze += (c.musze ? ' ' : '') + bez
    else c.inne += (c.inne ? ' ' : '') + bez
  }
  return c
}


// ---------- Postęp (tabelka na końcu panelu Progress, bez wpisu w czacie) ----------
const PANEL_P = 'pasek-kierownika-postep'
const SKRYPT_P = 'scripts/progress.py' // kopia z panel-postepu (identyczność: kontrola_repo.py)
const postep = atom({ plugin: 'pasek-kierownika', key: 'postep' } as const, null as Odczyt | null)
let postepTrwa = false
async function odswiezPostep($: EngineInterface) {
  if (postepTrwa) return
  postepTrwa = true
  const at = new Date().toLocaleTimeString('pl-PL')
  try {
    const cwd = await $.session.cwd()
    const f = await folderPluginu($)
    const r = await $.process.run([f.python, '-I', '-X', 'utf8', `${f.root}/${SKRYPT_P}`, 'odczyt', '--krotko'], { cwd, timeoutMs: 60_000 })
    await update($, postep, () => ({ text: (r.stdout || r.stderr || '(brak wyniku)').trimEnd(), at, isError: r.exitCode !== 0 }))
  } catch (err) {
    await update($, postep, () => ({ text: `Nie udało się uruchomić progress.py: ${String(err)}`, at, isError: true }))
  } finally {
    postepTrwa = false
  }
}
// ---------- wygląd: tekst z progress.py → sekcje i karty ----------
const KOLP = { niebieski: '#58a6ff', zolty: '#e3b341', rozowy: '#f778ba', zielony: '#3fb950', szary: '#8b949e' }
type GrupaP = { tytul: string; punkty: string[] }
type SekcjaP = { tytul: string; grupy: GrupaP[] }
function rozbierzPostep(tekst: string): { podsumowanie: string; sekcje: SekcjaP[] } {
  let podsumowanie = ''
  const sekcje: SekcjaP[] = []
  const linie = tekst.split(/\r?\n/)
  for (let i = 0; i < linie.length; i++) {
    const sur = linie[i] ?? ''
    const l = sur.trim()
    if (!l || (i === 0 && /^POSTĘP/.test(l))) continue
    const wciecie = /^\s+/.test(sur)
    const wielkie = l.length > 3 && l === l.toLocaleUpperCase('pl') && /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(l)
    const ost = sekcje[sekcje.length - 1]
    if (wielkie) sekcje.push({ tytul: l, grupy: [] })
    else if (!ost) podsumowanie += (podsumowanie ? ' ' : '') + l
    else if (wciecie) {
      const g = ost.grupy[ost.grupy.length - 1]
      if (g) g.punkty.push(l)
      else ost.grupy.push({ tytul: l, punkty: [] })
    } else ost.grupy.push({ tytul: l, punkty: [] })
  }
  return { podsumowanie, sekcje }
}
function kolorGrupy(punkty: string[]): string {
  const t = punkty.join(' ')
  if (/błąd|nie udało|stoi/i.test(t)) return 'error'
  if (/^(nic|żadn)|nic nie|nic nie ma/i.test(t)) return KOLP.szary
  return KOLP.zolty
}
// Tabelka Postępu: na końcu panelu Progress (i w starym panelu Postęp, jeśli jest jeszcze otwarty).
type UI = ReturnType<EngineInterface['ui']['resolve']>
// Zwijane sekcje panelu Progress (domyślnie zwinięte; klik rozwija).
const rozwin = atom({ plugin: 'pasek-kierownika', key: 'rozwin' } as const, { postep: false, historia: false, zgody: false, etap: false, kontekst: false, pliki: false, czaty: false } as Rozwin)
const przelacz = ($: EngineInterface, k: keyof Rozwin) => update($, rozwin, s => ({ ...s, [k]: !s[k] }))
const skroc = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t)
function widokPostepu($: EngineInterface, ui: UI, o: Odczyt | null, otwarte = true) {
  const { Box, Text, Button } = ui
  const r = o && !o.isError ? rozbierzPostep(o.text) : null
  const spokoj = r ? /nic nie pracuje/i.test(r.podsumowanie) : false
  if (!otwarte) {
    return (
      <Box key="postep" flexDirection="column" rowGap="xs" borderStyle="round" borderColor={spokoj ? 'promptBorder' : KOLP.zolty} paddingX="sm" paddingY="xs">
        <Box flexDirection="row" alignItems="center" columnGap="sm">
          <Text color={KOLP.niebieski} weight="semibold">📈 Postęp</Text>
          <Text color="subtle" size="caption">{o ? o.at : 'czytam…'}</Text>
          <Box flexGrow={1} />
          <Button key="odswiez" label="🔄" onPress={() => odswiezPostep($)} />
          <Button key="rozwin-p" label="Szczegóły ▾" onPress={() => przelacz($, 'postep')} />
        </Box>
        {o?.isError ? <Text color="error" size="footnote">{skroc(o.text, 160)}</Text> : null}
        {r && r.podsumowanie ? <Text size="footnote">{`${spokoj ? '😌' : '⚙️'} ${skroc(r.podsumowanie, 160)}`}</Text> : null}
      </Box>
    )
  }
  return (
    <Box key="postep" flexDirection="column" rowGap="md">
      <Box flexDirection="row" alignItems="center" columnGap="sm">
        <Text color={KOLP.niebieski} weight="semibold">📈 Postęp</Text>
        <Text color="subtle" size="caption">{o ? `odczyt ${o.at}` : 'czytam…'}</Text>
        <Box flexGrow={1} />
        <Button key="odswiez" label="🔄 Odśwież" onPress={() => odswiezPostep($)} />
        <Button key="rozwin-p" label="Zwiń ▴" onPress={() => przelacz($, 'postep')} />
      </Box>
      {o?.isError && <Text color="error">{o.text}</Text>}
      {r && r.podsumowanie ? (
        <Box borderStyle="round" borderColor={spokoj ? KOLP.zielony : KOLP.zolty} paddingX="sm" paddingY="xs">
          <Text>{`${spokoj ? '😌' : '⚙️'} ${r.podsumowanie}`}</Text>
        </Box>
      ) : null}
      {r?.sekcje.map((sek, n) => (
        <Box key={`s${n}`} flexDirection="column" rowGap="sm">
          <Text color={n === 0 ? KOLP.zolty : KOLP.rozowy} weight="semibold">{`${n === 0 ? '📋' : '📌'} ${sek.tytul}`}</Text>
          {sek.grupy.map((g, m) =>
            g.punkty.length === 0 ? (
              <Text key={`g${m}`} color="subtle" size="footnote">{`💾 ${g.tytul}`}</Text>
            ) : (
              <Box key={`g${m}`} flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
                <Box flexDirection="row" alignItems="center" columnGap="xs">
                  <Text color={kolorGrupy(g.punkty)}>●</Text>
                  <Text weight="semibold">{g.tytul}</Text>
                </Box>
                {g.punkty.map((pk, k) => (
                  <Text key={`p${k}`} color={/^(nic|żadn|w harmonogramie windows nic)/i.test(pk) ? 'subtle' : undefined} size="footnote">{`• ${pk}`}</Text>
                ))}
              </Box>
            ),
          )}
        </Box>
      ))}
      {!r && o && !o.isError ? <Text>{o.text}</Text> : null}
    </Box>
  )
}

// ---------- wygląd: Subagenci, Historia, Zgody (panel Progress, nad tabelką Postępu) ----------
const KOLOR_STANU: Record<AgentKarta['stan'], string> = { działa: KOLP.niebieski, czeka: KOLP.zolty, gotowy: KOLP.zielony, błąd: 'error' }
const KOLOR_DECYZJI: Record<Zgoda['decyzja'], string> = { allow: KOLP.zielony, ask: KOLP.zolty, deny: 'error' }
const godzina = (ms: number) => new Date(ms).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
function widokRdzenia($: EngineInterface, ui: UI, d: { karty: AgentKarta[]; paragony: Paragon[]; tura: Paragon | null; zgody: Zgoda[]; teraz: number; rozwin: Rozwin; timeline?: () => void }) {
  const { Box, Text, Button } = ui
  const wPracy = d.karty.filter(k => k.stan === 'działa' || k.stan === 'czeka').length
  const naglowekSekcji = (ikona: string, tytul: string, kolorT: string, opis: string) => (
    <Box flexDirection="row" alignItems="center" columnGap="xs" flexGrow={1} flexShrink={1}>
      <Text color={kolorT} weight="semibold">{`${ikona} ${tytul}`}</Text>
      <Text color="subtle" size="caption">{opis}</Text>
    </Box>
  )
  // Tura = jeden wiersz: kropka, godzina, liczby (bez zer), początek tekstu.
  const paragon = (p: Paragon, klucz: string, wToku: boolean) => {
    const kolorP = wToku ? KOLP.niebieski : p.bledy > 0 || p.powod === 'error' ? 'warning' : p.powod === 'aborted' ? KOLP.szary : KOLP.zielony
    const ms = wToku ? d.teraz - p.od : p.ms
    const cz = [czas(ms), `${p.narzedzia} narz.`]
    if (p.edycje) cz.push(`✎${p.edycje}`)
    if (p.bledy) cz.push(`${p.bledy} ${p.bledy === 1 ? 'błąd' : 'błędy'}`)
    if (p.agenci) cz.push(`${p.agenci} subag.`)
    if (wToku) cz.push('w toku')
    else if (p.powod === 'aborted') cz.push('przerwana')
    return (
      <Box key={klucz} flexDirection="row" alignItems="center" columnGap="xs">
        <Text color={kolorP}>●</Text>
        <Text size="footnote" weight="semibold" tabular>{godzina(p.od)}</Text>
        <Text size="caption" color={p.edycje ? KOLP.zolty : 'subtle'} tabular>{cz.join(' · ')}</Text>
        <Box flexGrow={1} flexShrink={1}><Text size="caption" color="subtle">{skroc(p.tekst ?? '', 50)}</Text></Box>
      </Box>
    )
  }
  const agenci = (
    <Box key="agenci" flexDirection="column" rowGap="xs" {...(wPracy ? { borderStyle: 'round', borderColor: KOLP.niebieski, paddingX: 'sm', paddingY: 'xs' } : {})}>
      {naglowekSekcji('🤖', 'Subagenci', KOLP.niebieski, d.karty.length ? `${wPracy} w pracy · ${d.karty.length} w tej sesji` : 'brak')}
      {d.karty.slice(-5).reverse().map(k => (
        <Box key={`karta-${k.id}`} flexDirection="row" alignItems="center" columnGap="xs">
          <Text color={KOLOR_STANU[k.stan]}>●</Text>
          <Box flexGrow={1} flexShrink={1}><Text size="footnote" weight="semibold">{skroc(k.opis || k.id, 50)}</Text></Box>
          <Text size="caption" color="subtle" tabular>{`${czas((k.koniec ?? d.teraz) - k.od)}${k.narzedzie ? ` · ${k.narzedzie}` : ''}`}</Text>
          <Text size="caption" color={KOLOR_STANU[k.stan]} weight="semibold">{k.stan}</Text>
        </Box>
      ))}
    </Box>
  )
  const wszystkieTury = d.paragony.slice(-10).reverse()
  const widoczneTury = d.rozwin.historia ? wszystkieTury : wszystkieTury.slice(0, d.tura ? 2 : 3)
  const historia = (
    <Box key="historia" flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        {naglowekSekcji('🧾', 'Historia tur', KOLP.rozowy, d.paragony.length ? `${d.paragony.length} zakończonych` : 'pierwsza tura trwa')}
        {d.timeline ? <Button key="timeline" label="⏪ Time Machine" onPress={d.timeline} /> : null}
      </Box>
      {d.tura ? paragon(d.tura, 'tura', true) : null}
      {widoczneTury.map((p, n) => paragon(p, `paragon-${n}`, false))}
      {wszystkieTury.length > widoczneTury.length || d.rozwin.historia ? (
        <Box flexDirection="row"><Button key="rozwin-h" label={d.rozwin.historia ? 'Zwiń ▴' : `Pokaż wszystkie (${wszystkieTury.length}) ▾`} onPress={() => przelacz($, 'historia')} /></Box>
      ) : null}
    </Box>
  )
  const ile = (x: Zgoda['decyzja']) => d.zgody.filter(z => z.decyzja === x).length
  const ost = d.zgody[d.zgody.length - 1]
  const podzial = [ile('allow') && `${ile('allow')} przepuszczone`, ile('ask') && `${ile('ask')} Auto/okienko`, ile('deny') && `${ile('deny')} odmowy`].filter(Boolean).join(' · ')
  const zgody = (
    <Box key="zgody" flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        {naglowekSekcji('🔐', `Zgody: ${d.zgody.length}`, KOLP.zolty, d.zgody.length ? `${podzial}${ost ? ` · ostatnia ${godzina(ost.czas)} ${ost.narzedzie}` : ''}` : 'brak')}
        {d.zgody.length ? <Button key="rozwin-z" label={d.rozwin.zgody ? '▴' : '▾'} onPress={() => przelacz($, 'zgody')} /> : null}
      </Box>
      {d.rozwin.zgody
        ? d.zgody.slice(-15).reverse().map((z, n) => (
            <Box key={`zgoda-${n}`} flexDirection="row" alignItems="center" columnGap="xs">
              <Text color={KOLOR_DECYZJI[z.decyzja]}>●</Text>
              <Text size="caption" color="subtle" tabular>{godzina(z.czas)}</Text>
              <Text size="footnote" weight="semibold">{z.narzedzie}</Text>
              <Text size="caption" color={KOLOR_DECYZJI[z.decyzja]}>{z.zrodlo}</Text>
              <Box flexGrow={1} flexShrink={1}><Text size="caption" color="subtle">{skroc(`${z.polecenie ?? ''}${z.agent ? ' · subagent' : ''}`, 60)}</Text></Box>
            </Box>
          ))
        : null}
    </Box>
  )
  return { agenci, historia, zgody }
}

// ---------- wygląd: Kontekst i cache, Aktywność plików, Inne czaty (0.3.36, decyzje 9-11 z rozdz. 12) ----------
// Brak store albo id sesji nie może zatrzymać panelu: wtedy sekcja Inne czaty jest po prostu pusta.
async function pulsyInnych($: EngineInterface): Promise<{ puls: Puls[]; ta: string }> {
  try {
    const puls = lista<Puls>(await $.store.get(K_PULS))
    return { puls, ta: await $.session.id() }
  } catch (err) {
    void dziennik($, `puls odczyt: ${String(err).slice(0, 200)}`)
    return { puls: [], ta: '' }
  }
}
// Zero wywołań modelu: dane z liczników, naglowka, tool.call i store. Panel-zmian: próbujemy znane nazwy poleceń, bez wpisywania ich w pole.
async function otworzZmiany($: EngineInterface) {
  for (const command of ['diff', 'changes']) {
    try {
      await $.command.run({ command })
      return
    } catch (err) {
      void dziennik($, `panel zmian ${command}: ${String(err).slice(0, 200)}`)
    }
  }
  $.ui.toast('Nie udało się otworzyć panelu zmian - otwórz go w aplikacji ręcznie')
}

const CZATY_OKNO = 6 * 3600_000 // inne sesje starsze niż 6 h nie są pokazywane

function widokDodatkow(
  $: EngineInterface,
  ui: UI,
  d: { lic: Liczniki | null; nag: Naglowek | null; pliki: Plik[]; puls: Puls[]; ta: string; teraz: number; rozwin: Rozwin },
) {
  const { Box, Text, Button } = ui
  const zwijana = (klucz: keyof Rozwin, ikona: string, tytul: string, kolorT: string, opis: string, tresc: RenderChildren) => (
    <Box key={klucz} flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        <Box flexDirection="row" alignItems="center" columnGap="xs" flexGrow={1} flexShrink={1}>
          <Text color={kolorT} weight="semibold">{`${ikona} ${tytul}`}</Text>
          <Text color="subtle" size="caption">{opis}</Text>
        </Box>
        <Button key={`rozwin-${klucz}`} label={d.rozwin[klucz] ? 'Zwiń ▴' : 'Pokaż ▾'} onPress={() => przelacz($, klucz)} />
      </Box>
      {d.rozwin[klucz] ? tresc : null}
    </Box>
  )

  // Kontekst i cache: stan okna, odliczanie cache, tokeny od restartu (naglowek), koszt sesji
  const l = d.lic
  const nag = d.nag
  const ctx = l?.ctxPct == null ? null : Math.round(l.ctxPct)
  const cachePoz = l?.cacheWygasa ? Math.max(0, l.cacheWygasa - d.teraz) : null
  const opisK = `${ctx == null ? 'brak odczytu' : `${ctx}% okna`}${cachePoz != null ? ` · cache ${odliczanie(cachePoz)}` : ''}`
  const trescK = (
    <Box flexDirection="column" rowGap="xs">
      <Text size="footnote">{`Okno: ${l?.ctxTok != null ? tok(l.ctxTok) : '?'} z ${tok(l?.ctxOkno ?? 0)} tokenów`}</Text>
      <Text size="footnote">{`Cache: ${cachePoz != null && cachePoz > 0 ? `zostało ${odliczanie(cachePoz)}` : 'wygasł - następny prompt zapisze go od nowa'} · okno ${l?.cacheTtl === 5 * 60_000 ? '5 min' : '1 h'}`}</Text>
      {nag?.trafienia != null ? <Text size="footnote">{`Trafienia cache: ${nag.trafienia}%`}</Text> : null}
      <Text size="footnote">{`Od restartu: odczyt ${tok(nag?.tokOdczyt ?? 0)} · zapis ${tok(nag?.tokZapis ?? 0)} · wejście ${tok(nag?.tokIn ?? 0)} · wyjście ${tok(nag?.tokOut ?? 0)}`}</Text>
      {l?.koszt != null ? <Text size="footnote">{`Koszt sesji (cena API): ${l.koszt.toFixed(2)} $`}</Text> : null}
    </Box>
  )

  // Aktywność plików: lista zmienionych plików tej sesji + przycisk panelu zmian aplikacji (bez własnego diffu)
  const ostPlik = d.pliki[0]
  const opisP = ostPlik ? `${d.pliki.length} w tej sesji · ostatni ${godzina(ostPlik.czas)}` : 'brak zmian'
  const trescP = (
    <Box flexDirection="column" rowGap="xs">
      {d.pliki.slice(0, 10).map((p, n) => (
        <Box key={`plik-${n}`} flexDirection="row" alignItems="center" columnGap="xs">
          <Box flexGrow={1} flexShrink={1}><Text size="footnote" weight="semibold">{skroc(p.sciezka.split(/[\\/]/).slice(-2).join('/'), 60)}</Text></Box>
          <Text size="caption" color="subtle" tabular>{`×${p.ile} · ${godzina(p.czas)}`}</Text>
        </Box>
      ))}
      {d.pliki.length ? <Box flexDirection="row"><Button key="zmiany" label="📂 Panel zmian aplikacji" onPress={() => void otworzZmiany($)} /></Box> : null}
    </Box>
  )

  // Inne czaty: puls sesji z paskiem (store, ostatnie 6 h), bez tokenów; odświeżenie = ponowny odczyt progress.py
  const inne = d.puls.filter(p => p.sesja !== d.ta && d.teraz - p.ostatni < CZATY_OKNO).slice().reverse()
  const pierwszyInny = inne[0]
  const opisC = pierwszyInny ? `${inne.length} innych · ostatnia ${godzina(pierwszyInny.ostatni)}` : 'brak innych'
  const trescC = (
    <Box flexDirection="column" rowGap="xs">
      {inne.length ? (
        inne.map(p => (
          <Box key={`czat-${p.sesja}`} flexDirection="row" alignItems="center" columnGap="xs">
            <Text color={KOLP.niebieski}>●</Text>
            <Box flexGrow={1} flexShrink={1}><Text size="footnote" weight="semibold">{skroc(p.projekt || 'sesja', 40)}</Text></Box>
            <Text size="caption" color="subtle" tabular>{`${p.prompty} prompt. · ${godzina(p.ostatni)}`}</Text>
          </Box>
        ))
      ) : (
        <Text size="footnote" color="subtle">Brak innych sesji z paskiem w ostatnich 6 h. Pełna tabelka sesji jest w sekcji Postęp.</Text>
      )}
      <Box flexDirection="row"><Button key="czaty-odswiez" label="🔄 Odśwież" onPress={() => void odswiezPostep($)} /></Box>
    </Box>
  )

  return [
    zwijana('kontekst', '📊', 'Kontekst i cache', KOLP.niebieski, opisK, trescK),
    zwijana('pliki', '📁', 'Aktywność plików', KOLP.zolty, opisP, trescP),
    zwijana('czaty', '💬', 'Inne czaty', KOLP.rozowy, opisC, trescC),
  ]
}

// ---------- Wyjaśnij ----------
function noweSlowa(tekst: string): string[] {
  const sekcja = tekst.split(/SŁOWA DO ZAPAMIĘTANIA/i)[1] ?? ''
  return sekcja
    .split(/\r?\n/)
    .map(l => l.replace(/^[\s•*-]+/, '').split(/\s[—–-]\s/)[0]?.trim() ?? '')
    .filter(s => s && s.length <= 40)
}

async function wyjasnij($: EngineInterface, dokladnie: boolean) {
  await update($, wyjasnienie, () => ({ kind: 'pisze', tekst: '' }) as Stan)
  const otwarty = $.ui.open({ id: PANEL_W, title: 'Explain', focus: true })
  void otwarty.then(o => dziennik($, `wyjasnij open: ${JSON.stringify(o)}`))
  const znane = lista<string>(await $.store.get(K_SLOWA))
  const bezPowtorek = znane.length ? `\nTe słowa użytkownik już zna, nie tłumacz ich ponownie: ${znane.slice(-80).join(', ')}.` : ''
  let r
  if (dokladnie) {
    r = await $.model.fork({ prompt: `Wyjaśnij, co właśnie zrobiłeś w ostatniej pracy w tej rozmowie. ${FORMAT}${bezPowtorek}` })
  } else {
    const czynnosci = (await read($, akcje)).map(a => `- ${a}`).join('\n') || '- (bez zmian w plikach i poleceń)'
    const prompt = `Poniżej zapis jednej tury pracy asystenta AI.\nUżytkownik poprosił: ${await read($, polecenie)}\nCo asystent zrobił:\n${czynnosci}\nOdpowiedź asystenta (skrót): ${(await read($, odpowiedz)).slice(0, 2500)}\n\nWyjaśnij tę turę użytkownikowi. ${FORMAT}${bezPowtorek}`
    r = await $.model.complete({ model: MODEL_TANI, prompt, maxTokens: 700 })
  }
  if (!(await otwarty).isPlaced) $.ui.toast('Wyjaśnienie gotowe — poszerz okno, żeby zobaczyć panel')
  if (!r.isAnswered) {
    await update($, wyjasnienie, () => ({ kind: 'blad', tekst: `Nie udało się (${r.reason}). Spróbuj ponownie.` }) as Stan)
    return
  }
  const proj = (await read($, naglowek))?.projekt ?? ''
  const wpis: Wpis = { czas: await $.clock.now(), projekt: proj, tekst: r.text, dokladnie }
  const wszystkie = [...lista<Wpis>(await $.store.get(K_HISTORIA)), wpis].slice(-30)
  await $.store.set(K_HISTORIA, wszystkie)
  await update($, historia, () => wszystkie)
  await update($, ogladany, () => wszystkie.length - 1)
  const dodane = noweSlowa(r.text).filter(s => !znane.some(z => z.toLowerCase() === s.toLowerCase()))
  if (dodane.length) await $.store.set(K_SLOWA, [...znane, ...dodane].slice(-300))
  await update($, wyjasnienie, () => ({ kind: 'gotowe', tekst: '' }) as Stan)
}

function startWyjasnij($: EngineInterface, dokladnie: boolean) {
  wyjasnij($, dokladnie).catch(err =>
    update($, wyjasnienie, () => ({ kind: 'blad', tekst: `Nie udało się (${String(err)}).` }) as Stan),
  )
}

// ---------- rejestracja ----------
export const register: Register = on => {
  let zegar = 0

  on('session.start', async ($, e, next) => {
    await update($, akcje, () => [])
    await update($, historia, () => lista<Wpis>([]))
    const zapis = lista<Wpis>(await $.store.get(K_HISTORIA))
    await update($, historia, () => zapis)
    await update($, ogladany, () => Math.max(0, zapis.length - 1))
    await $.command.register({ name: 'wyjasnij', description: 'Wyjaśnij prostym językiem, co Claude zrobił w ostatniej turze' })
    void odswiez($)
    void odswiezNaglowek($)
    void odswiezEtap($)
    void odswiezAgentow($)
    // zegar: co 15 s przerysuj pasek (cache, „ostatnia”) i sprawdź subagentów, co minutę odczytaj liczniki (bez tokenów)
    $.clock.every(15_000, async () => {
      zegar++
      await update($, tik, n => n + 1)
      void odswiezAgentow($)
      if (zegar % 4 === 0) await odswiez($)
    })
    return next(e)
  })

  // Stop: tylko zapis do dziennika, kto go wysłał (czy w chmurze robi to sama aplikacja); przed pierwszym await.
  on('session.stop', ($, e, next) => {
    void dziennik($, `stop: source=${e.source ?? '?'} via=${e.via ?? '?'}`)
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('command.run', { command: 'wyjasnij' }, async ($, e) => {
    startWyjasnij($, false)
    return { text: 'Wyjaśniam w panelu bocznym.' }
  })

  // Hooki obserwujące: błąd paska nie może zatrzymać polecenia ani narzędzia. Własna praca w try,
  // next(e) dokładnie raz; .catch woła next tylko, gdy hook nie zdążył (drugi next uruchomiłby narzędzie ponownie).
  on('prompt.submit', async ($, e, next) => {
    try {
      await update($, polecenie, () => e.text.slice(0, 500))
      await update($, akcje, () => [])
      const nag = await read($, naglowek)
      await odswiezNaglowek($, { polecen: (nag?.polecen ?? 0) + 1 })
    } catch (err) {
      void dziennik($, `prompt.submit: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // cache: po każdej odpowiedzi modelu (koniec tury) i przy każdym kroku z narzędziem w trakcie tury
  on('session.measure', { changed: 'promptCache' }, async ($, e, next) => {
    await zapiszCache($, e.promptCache)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const agent = e.agentId
    try {
      if (!agent) void $.session.usage().then(u => zapiszCache($, u.promptCache)).catch(() => {})
      if (!agent && ZMIENIA.test(e.tool)) {
        const x = e as unknown as { command?: unknown; file_path?: unknown }
        const co = x.command != null ? `Uruchomił polecenie: ${String(x.command).slice(0, 160)}` : `Zmienił plik: ${String(x.file_path ?? '')}`
        await update($, akcje, l => [...l, co].slice(-30))
      }
      if (agent) {
        const opis = `${e.tool}${(() => { const d = opisNarzedzia(e.tool, e); return d ? `: ${d.slice(0, 80)}` : '' })()}`
        narzedzieAgenta.set(agent, opis)
        await update($, karty, l => (l.some(k => k.id === agent) ? l.map(k => (k.id === agent ? { ...k, narzedzie: opis } : k)) : l))
        void odswiezAgentow($)
      } else {
        await liczTure($, p => ({ ...p, narzedzia: p.narzedzia + 1, edycje: p.edycje + (EDYCJA.test(e.tool) ? 1 : 0), agenci: p.agenci + (/^(Agent|Task)$/.test(e.tool) ? 1 : 0) }))
        // Aktywność plików (0.3.36): tylko lista zmienionych plików tej sesji, bez własnego diffu
        const plik = (e as unknown as { file_path?: unknown }).file_path
        if (EDYCJA.test(e.tool) && typeof plik === 'string' && plik) {
          const teraz = await $.clock.now()
          await update($, pliki, l => [{ sciezka: plik, ile: (l.find(p => p.sciezka === plik)?.ile ?? 0) + 1, czas: teraz }, ...l.filter(p => p.sciezka !== plik)].slice(0, 20))
        }
      }
    } catch (err) {
      void dziennik($, `tool.call: ${String(err).slice(0, 200)}`)
    }
    if (!agent) {
      // główna sesja: błąd narzędzia liczy się do paragonu tury; własny błąd paska nie może zgubić wyniku
      const wynik = await next(e)
      try {
        if ((wynik as { isError?: boolean } | undefined)?.isError) await liczTure($, p => ({ ...p, bledy: p.bledy + 1 }))
      } catch (err) {
        void dziennik($, `paragon: ${String(err).slice(0, 200)}`)
      }
      return wynik
    }
    // subagent: po narzędziu (także po decyzji w okienku zgody) zdejmij „czeka na zgodę”
    const wynik = await next(e)
    try {
      await update($, agenci, s => (s.czekaja.includes(agent) ? { ...s, czekaja: s.czekaja.filter(id => id !== agent) } : s))
    } catch (err) {
      void dziennik($, `agenci po narzędziu: ${String(err).slice(0, 200)}`)
    }
    return wynik
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // Okienko zgody dla subagenta = czeka na człowieka (żółty licznik). Tylko obserwacja: decyzję zostawia silnikowi i Tobie.
  on('classic.PermissionRequest', async ($, e, next) => {
    const agent = e.agent_id
    try {
      if (agent) {
        await update($, agenci, s => (s.czekaja.includes(agent) ? s : { ...s, czekaja: [...s.czekaja, agent] }))
        void odswiezAgentow($)
      }
      // okienko = decyzja należy do człowieka: oznacz ostatnie „pyta” tego narzędzia w Zgodach
      const nazwa = String((e as { tool_name?: unknown }).tool_name ?? '')
      await update($, zgody, l => {
        const i = l.map(z => z.decyzja === 'ask' && z.narzedzie === nazwa && !z.zrodlo.startsWith('Ty')).lastIndexOf(true)
        return i < 0 ? l : l.map((z, n) => (n === i ? { ...z, zrodlo: 'Ty (okienko zgody)' } : z))
      })
    } catch (err) {
      void dziennik($, `zgoda: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // Zgody: hook TYLKO obserwuje - bierze decyzję silnika (next), zapisuje ją i oddaje bez zmian.
  on('tool.check', async ($, e, next) => {
    const v = await next(e)
    try {
      // tylko prawdziwe wywołania (zapytania $.tool.check innych modów nie mają tool_use_id); automatyczne odczyty pomijamy
      if (e.tool_use_id && !(v.decision === 'allow' && e.isReadOnly && !v.rule)) {
        const wpis: Zgoda = { czas: await $.clock.now(), narzedzie: e.tool, polecenie: opisNarzedzia(e.tool, e.input), decyzja: v.decision, zrodlo: zrodloZgody(v), agent: !!e.agentId }
        await update($, zgody, l => [...l, wpis].slice(-MAKS))
      }
    } catch (err) {
      void dziennik($, `tool.check: ${String(err).slice(0, 200)}`)
    }
    return v
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // Historia: „paragon” tury głównej sesji (subagenci mają własne tury z agentId - pomijamy)
  on('turn.start', async ($, e, next) => {
    try {
      if (!e.agentId) {
        const p: Paragon = { turnId: e.turnId, tekst: maskuj(e.text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 100), od: await $.clock.now(), ms: 0, narzedzia: 0, edycje: 0, bledy: 0, agenci: 0, powod: '' }
        await update($, tura, () => p)
      }
    } catch (err) {
      void dziennik($, `turn.start: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('turn.complete', async ($, e, next) => {
    const wynik = await next(e)
    void odswiezAgentow($)
    if (!e.agentId) {
      try {
        const p = await read($, tura)
        if (p) {
          const gotowy: Paragon = { ...p, ms: e.durationMs, powod: e.isAborted ? 'aborted' : e.reason }
          await update($, paragony, l => [...l, gotowy].slice(-MAKS))
          await update($, tura, () => null)
        }
      } catch (err) {
        void dziennik($, `paragon: ${String(err).slice(0, 200)}`)
      }
      await update($, odpowiedz, () => (wynik.text ?? '').slice(0, 3000))
      const nagT = await read($, naglowek)
      const t = tokenyZ(wynik)
      await odswiezNaglowek($, {
        ostatnia: await $.clock.now(),
        trafienia: trafieniaZ(wynik) ?? nagT?.trafienia ?? null,
        tokOdczyt: (nagT?.tokOdczyt ?? 0) + t.todc,
        ost: { odc: t.todc, zap: t.tzap, in: t.tin, out: t.tout },
        tokZapis: (nagT?.tokZapis ?? 0) + t.tzap,
        tokIn: (nagT?.tokIn ?? 0) + t.tin,
        tokOut: (nagT?.tokOut ?? 0) + t.tout,
      })
      // Inne czaty (0.3.36): puls tej sesji w store, bez wywołań modelu
      try {
        const sid = await $.session.id()
        const nagP = await read($, naglowek)
        const dotad = lista<Puls>(await $.store.get(K_PULS)).filter(p => p.sesja !== sid)
        await $.store.set(K_PULS, [...dotad, { sesja: sid, projekt: nagP?.projekt ?? '', ostatni: await $.clock.now(), prompty: nagP?.polecen ?? 0 }].slice(-8))
      } catch (err) {
        void dziennik($, `puls: ${String(err).slice(0, 200)}`)
      }
      await odswiez($)
      await odswiezEtap($)
      void odswiezPostep($) // bez czekania; gdy poprzedni odczyt trwa, ten się nie uruchamia (postepTrwa)
    }
    return wynik
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    if (e.surface === 'terminal') return next(e) // w terminalu jest własny pasek statusu
    const { Box, Text, Button } = $.ui.resolve(e)
    await read($, tik) // odświeżanie czasu co 15 s
    const l = await read($, liczniki)
    const nag = await read($, naglowek)
    const teraz = await $.clock.now()
    const ctx = l?.ctxPct ?? 0
    const pora = ctx >= PROG_END
    const reset = (iso: string | null) => (iso ? czas(Date.parse(iso) - teraz) : '')

    // licznik: obramowana pigułka - kropka w kolorze progu, „Nazwa (NN%)” i dopisek; procent kolorowy dopiero od progu ostrzeżenia
    // wysokość jak przyciski: mała czcionka + odstęp „xs” w pionie (wybrane z testu A-F w 0.3.8, wariant C)
    const chip = (klucz: string, nazwa: string, pct: number | null, opis: string, k: string) => {
      return (
        <Box key={klucz} flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
          <Text color={k} size="footnote">●</Text>
          <Text size="footnote" weight="semibold" color={k === NIEBIESKI ? undefined : k} tabular>{`${nazwa} (${pct == null ? '?' : `${Math.round(pct)}%`})`}</Text>
          {opis ? <Text size="footnote" color="subtle" tabular>{opis}</Text> : null}
        </Box>
      )
    }

    // kontekst: pasek (tło + wypełnienie z dwóch Boxów; dokumentacja modów zaleca to do poziomu zużycia zamiast Progress).
    // Pełny przy PROG_END% okna (400k przy 1M) - wtedy też czerwony; tokeny mogą rosnąć dalej, pasek stoi pełny.
    const sesja = (k: string) => {
      const pelny = (l?.ctxOkno ? (l.ctxOkno * PROG_END) / 100 : 0) || 400_000
      // pełne procenty: silnik odrzuca szerokość z ułamkiem („30.864%”) i wtedy nie rysuje całego paska
      const wyp = l?.ctxTok != null ? Math.round(Math.min(100, Math.max(0, (l.ctxTok / pelny) * 100))) : 0
      return (
        <Box key="ctx" flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
          <Box width={5} height={0.45} flexShrink={0} backgroundColor="promptBorder">
            <Box width={`${wyp}%`} height="100%" backgroundColor={k} />
          </Box>
          <Text size="footnote" weight="semibold" color={k === NIEBIESKI ? undefined : k} tabular>{`(${l?.ctxPct == null ? '?' : `${Math.round(l.ctxPct)}%`})`}</Text>
          <Text size="footnote" color="subtle" tabular>{`${tys(l?.ctxTok ?? null)}/${tys(l?.ctxOkno ?? null)}`}</Text>
        </Box>
      )
    }

    // ile % limitu 5h zużyła ta sesja (od jej początku, jak czas sesji)
    const ag = await read($, agenci)
    const h5s = await read($, h5sesja)
    const h5Tej = h5s && l && h5s.od === l.start ? `${zuzyte5h(h5s)}/5h` : null

    // cache: tylko ile minut zostało (długość okna 1 h / 5 min nie jest pokazywana)
    const cachePozostalo = l?.cacheWygasa ? Math.max(0, l.cacheWygasa - teraz) : null
    const cacheKolor = (cachePozostalo ?? 0) > 0 ? ZIELONY : 'warning'

    // linia 2: szczegóły przyciszone
    // ostatnia odpowiedź przeliczona na „tokeny wejścia” stawkami modelu: koszt = suma × cena wejścia
    const c = cenyModelu(nag?.model ?? '')
    const mZap = l?.cacheTtl === 5 * 60_000 ? 1.25 : 2
    const o = nag?.ost
    const wazone = o ? { odc: (o.odc * c.odc) / c.in, zap: o.zap * mZap, in: o.in, out: (o.out * c.out) / c.in } : null
    const suma = wazone ? wazone.odc + wazone.zap + wazone.in + wazone.out : 0
    // skrót (użytkownik 09.12 noc): „2 pyt. 4h 26m $0.92 1%/5h · $0.00 (33,6k), ca 20,5k, in 2, za 7,1k, out 6,1k · C 98%”
    const tokK = (n: number) => tokD(n).replace('.', ',')
    const szczegoly = [
      [`${nag?.polecen ?? 0} pyt.${l ? ` ${czas(teraz - l.start)}` : ''}`, l?.koszt != null ? `$${l.koszt.toFixed(2)}` : null, h5Tej]
        .filter(Boolean)
        .join(' '),
      wazone
        ? `$${((suma * c.in) / 1e6).toFixed(2)} (${tokK(suma)}), ca ${tokK(wazone.odc)}, in ${tokK(wazone.in)}, za ${tokK(wazone.zap)}, out ${tokK(wazone.out)}`
        : null,
      nag?.trafienia != null ? `C ${nag.trafienia}%` : null,
    ]
      .filter(Boolean)
      .join(' · ')

    return (
      <Box flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="md" paddingY="sm">
        <Text>
          {nag?.galaz ? <Text color={ZIELONY}>{`⎇ ${nag.galaz} `}</Text> : null}
          <Text color="subtle">{szczegoly}</Text>
        </Text>
        <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="sm" rowGap={0.45}>
          {l ? (
            [
              sesja(kolorSesji(l.ctxPct)),
              // po /clear (kontekst nieznany) silnik podaje stare 5h/7d z ostatniej odpowiedzi tej sesji - nie pokazuj ich
              l.ctxPct == null ? null : chip('h5', '5h', l.h5Pct, reset(l.h5Reset), kolor(l.h5Pct, 75, 90)),
              l.ctxPct == null ? null : chip('tydz', '7d', l.tydzPct, reset(l.tydzReset), kolor(l.tydzPct, 75, 90)),
            ]
          ) : (
            <Text color="subtle">liczniki pojawią się po pierwszej odpowiedzi</Text>
          )}
          {cachePozostalo != null ? (
            <Box key="cache" flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
              <Text color={cacheKolor} size="footnote">●</Text>
              <Text color={cacheKolor} size="footnote" weight="semibold" tabular>{`cache (${odliczanie(cachePozostalo)})`}</Text>
            </Box>
          ) : null}
        </Box>
        <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="sm" rowGap={1.3}>
          <Button key="etap" onPress={async () => { void odswiezEtap($); void odswiezPostep($); await dziennik($, 'klik etap'); const o = await $.ui.open({ id: PANEL_E, title: 'Progress', focus: true }); await dziennik($, `etap open: ${JSON.stringify(o)} panes: ${JSON.stringify(await $.ui.panes())}`) }}>
            Progress
            {ag.aktywne > 0 ? <Text color={ag.czekaja.length ? ZOLTY : 'subtle'} tabular>{` ·${ag.aktywne}${ag.czekaja.length ? ' zgoda' : ''}`}</Text> : null}
          </Button>
          <Button key="narzedzia" label="Tools" onPress={async () => { const o = await $.ui.open({ id: PANEL_N, title: 'Tools', focus: true }); await dziennik($, `narzedzia open: ${JSON.stringify(o)}`) }} />
          <Button key="wyjasnij" label="Explain" onPress={() => { void dziennik($, 'klik wyjasnij'); startWyjasnij($, false) }} />
          <Button key="end-pytanie" label="End?" onPress={() => { void dziennik($, 'klik end-pytanie'); poKliknieciu($, () => wyslij($, PYTANIE_END)) }} />
          <Button key="end" label={pora ? '/end · zapisz i /clear' : '/end'} variant={pora ? 'primary' : 'secondary'} onPress={() => poKliknieciu($, () => uruchom($, ['end', 'rdzen:end']))} />
          <Button key="wyczysc" label="/clear" onPress={() => wpisz($, '/clear')} />
          <Button key="dzialamy" label="Continue" onPress={() => poKliknieciu($, () => wyslij($, 'Działamy dalej'))} />
          <Button key="zrob-to" label="Do it" onPress={() => poKliknieciu($, () => wyslij($, ZROB_TO))} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANEL_N }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    let kat: ReturnType<typeof przeczytajKatalog> | null = null
    let blad = ''
    try {
      const f = await folderPluginu($)
      kat = przeczytajKatalog(String(await $.fs.read(`${f.root}/${KATALOG_W_PLUGINIE}`)))
    } catch (err) { blad = String(err) }
    if (!kat) {
      return (
        <Box flexDirection="column" padding={1}>
          <Text weight="semibold">Narzędzia</Text>
          <Text color="error">{`Nie mogę odczytać katalogu ${KATALOG_W_PLUGINIE} z folderu pluginu: ${blad}`}</Text>
        </Box>
      )
    }
    const znaczek = (g: string) => {
      const m = MIEJSCA[g]
      if (!m) return null
      return (
        <Box key={g} backgroundColor={m.kolor} paddingX="xs">
          <Text size="caption" weight="semibold" color="#ffffff">{m.tekst}</Text>
        </Box>
      )
    }
    const karta = (p: Pozycja, pokazKiedy: boolean) => (
      <Box key={p.nazwa} flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
        <Box flexDirection="row" alignItems="center" columnGap="xs" flexWrap="wrap">
          <Text weight="bold">{p.nazwa}</Text>
          <Box flexGrow={1} />
          {p.gdzie.map(znaczek)}
        </Box>
        <Text color="subtle" size="footnote">{p.coRobi}</Text>
        {pokazKiedy && p.kiedy ? <Text size="footnote">{`Kiedy: ${p.kiedy}`}</Text> : null}
      </Box>
    )
    const grupa = (klucz: string, tytul: string, opis: string, pozycje: Pozycja[], pokazKiedy: boolean) =>
      pozycje.length === 0 ? null : (
        <Box key={klucz} flexDirection="column" rowGap="xs">
          <Box flexDirection="row" alignItems="center" columnGap="xs">
            <Text size="heading" weight="semibold">{tytul}</Text>
            <Text color="subtle" size="caption">{`${pozycje.length} · ${opis}`}</Text>
          </Box>
          {pozycje.map(p => karta(p, pokazKiedy))}
        </Box>
      )
    const komendy = kat.narzedzia.filter(p => p.nazwa.startsWith('/'))
    const samo = kat.narzedzia.filter(p => !p.nazwa.startsWith('/') && /samo/.test(p.kiedy))
    const inne = kat.narzedzia.filter(p => !komendy.includes(p) && !samo.includes(p))
    return (
      <Box flexDirection="column" padding={1} rowGap="md">
        <Box flexDirection="row" alignItems="center" columnGap="xs" flexWrap="wrap">
          <Text color="subtle" size="caption">Gdzie działa:</Text>
          {['L', 'C', 'X'].map(znaczek)}
        </Box>
        {grupa('kom', 'Na komendę', 'wpisz w polu', komendy, true)}
        {grupa('samo', 'Działa samo', 'nic nie wpisujesz', samo, false)}
        {grupa('inne', 'Panele i wzory', 'pod ręką', inne, true)}
        {kat.plany.length > 0 && (
          <Box flexDirection="column" rowGap="xs">
            <Text size="heading" weight="semibold">W planach</Text>
            {kat.plany.map(pl => (
              <Box key={pl.nazwa} flexDirection="row" columnGap="xs">
                <Text color="warning">○</Text>
                <Text size="footnote"><Text weight="semibold">{pl.nazwa}</Text>{pl.opis ? ` - ${pl.opis}` : ''}</Text>
              </Box>
            ))}
          </Box>
        )}
        <Text color="subtle" size="caption">Źródło: moje-narzedzia / KATALOG.md · odczyt przy każdym otwarciu, bez kosztu tokenów</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANEL_P }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box } = ui
    return <Box flexDirection="column" padding={1}>{widokPostepu($, ui, await read($, postep))}</Box>
  })

  on('ui.render', { component: 'Pane', requestId: PANEL_E }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const et = await read($, etap)
    await read($, tik) // czas pracy subagentów i bieżącej tury odświeża się co 15 s
    const rw = await read($, rozwin)
    const r = widokRdzenia($, ui, { karty: await read($, karty), paragony: await read($, paragony), tura: await read($, tura), zgody: await read($, zgody), teraz: await $.clock.now(), rozwin: rw, timeline: () => { void dziennik($, 'klik timeline'); poKliknieciu($, () => uruchom($, ['timeline', 'time-machine:timeline'])) } })
    const tabelkaPostepu = widokPostepu($, ui, await read($, postep), rw.postep)
    const inne = await pulsyInnych($)
    const dodatkiW = widokDodatkow($, ui, { lic: await read($, liczniki), nag: await read($, naglowek), pliki: await read($, pliki), puls: inne.puls, ta: inne.ta, teraz: await $.clock.now(), rozwin: rw })
    // Kolejność (użytkownik, 09.12): Etap → Subagenci → Postęp → Następny krok → Historia tur → Zgody.
    if (!et) {
      return (
        <Box flexDirection="column" padding={1} rowGap="md">
          <Box flexDirection="column" rowGap="xs">
            <Text weight="semibold" color={KOL.niebieski}>🧭 Etap projektu</Text>
            <Text color="subtle" size="footnote">Ten folder nie ma docs/STAN.md ani STAN.md.</Text>
          </Box>
          {r.agenci}
          {tabelkaPostepu}
          {r.historia}
          {r.zgody}
          {dodatkiW}
        </Box>
      )
    }
    const statusy = et.statusy ?? []
    const gotowe = statusy.filter(s => kolorStatusu(s.status) === KOL.zielony).length
    const maSzczegoly = statusy.length > 0 || et.decyzje.length > 0
    return (
      <Box flexDirection="column" padding={1} rowGap="md">
        <Box flexDirection="column" rowGap="xs">
          <Text color={KOL.niebieski} weight="semibold">🧭 Etap</Text>
          <Text size="heading" weight="bold">{et.faza}</Text>
          {et.cel ? <Text color="subtle" size="footnote">{`Cel: ${et.cel}`}</Text> : null}
        </Box>
        {r.agenci}
        {tabelkaPostepu}
        <Box flexDirection="column" rowGap="xs" borderStyle="round" borderColor={KOL.zolty} paddingX="sm" paddingY="xs">
          <Box flexDirection="row" alignItems="center" columnGap="xs">
            <Box flexGrow={1}><Text color={KOL.zolty} weight="semibold">👉 Następny krok</Text></Box>
            {maSzczegoly ? <Button key="rozwin-e" label={rw.etap ? 'Zwiń ▴' : 'Statusy i decyzje ▾'} onPress={() => przelacz($, 'etap')} /> : null}
          </Box>
          <Text>{et.nastepny}</Text>
          {rw.etap && statusy.length > 0 && (
            <Box flexDirection="column" rowGap="xs">
              <Box flexDirection="row" alignItems="center" columnGap="xs">
                <Text color={KOL.zielony} weight="semibold">📊 Statusy</Text>
                <Text color="subtle" size="caption">{`${gotowe} z ${statusy.length} gotowe`}</Text>
              </Box>
              {statusy.map((s, i) => (
                <Box key={`s${i}`} flexDirection="row" alignItems="center" columnGap="xs">
                  <Text color={kolorStatusu(s.status)}>●</Text>
                  <Box flexGrow={1} flexShrink={1}><Text size="footnote">{s.element}</Text></Box>
                  <Text size="caption" color={kolorStatusu(s.status)} weight="semibold">{s.status}</Text>
                </Box>
              ))}
            </Box>
          )}
          {rw.etap && et.decyzje.length > 0 && (
            <Box flexDirection="column" rowGap="xs">
              <Text color={KOL.rozowy} weight="semibold">✅ Ostatnie decyzje</Text>
              {et.decyzje.map((d, i) => (
                <Text key={`d${i}`} size="footnote">{'• '}{akcentuj(Text, d)}</Text>
              ))}
            </Box>
          )}
          <Text color="subtle" size="caption">{`Źródło: ${et.plik} · odświeża się po każdej odpowiedzi`}</Text>
        </Box>
        {r.historia}
        {r.zgody}
        {dodatkiW}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANEL_W }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const s = await read($, wyjasnienie)
    const wszystkie = await read($, historia)
    const i = Math.min(await read($, ogladany), wszystkie.length - 1)
    const w = wszystkie[i]
    const ileSlow = lista<string>(await $.store.get(K_SLOWA)).length
    const linia = (k: string) => <Text key={k} color="inactive">{'─'.repeat(28)}</Text>
    const czesci = w ? rozbierz(w.tekst) : null
    const sekcja = (k: string, ikona: string, tytul: string, kolorT: string, tresc: unknown) => (
      <Box key={k} flexDirection="column" rowGap="xs">
        <Text color={kolorT} weight="semibold">{`${ikona} ${tytul}`}</Text>
        {tresc as never}
      </Box>
    )
    return (
      <Box flexDirection="column" padding={1} rowGap="sm">
        {s.kind === 'pisze' && <Text color="subtle">✍️ Piszę prostym językiem…</Text>}
        {s.kind === 'blad' && <Text color="error">{s.tekst}</Text>}
        {s.kind !== 'pisze' && !w && <Text color="subtle">Kliknij „Explain” nad polem wpisywania albo wpisz /wyjasnij.</Text>}
        {s.kind !== 'pisze' && w && czesci && (
          <Box flexDirection="column" rowGap="sm">
            <Box flexDirection="column">
              <Text color={KOL.zielony} weight="semibold">🧩 Ta sesja</Text>
              <Text color="subtle" size="footnote">{`${w.projekt} · ${new Date(w.czas).toLocaleString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${i + 1} z ${wszystkie.length}${w.dokladnie ? ' · pełny kontekst' : ''}`}</Text>
            </Box>
            {czesci.inne ? <Text>{czesci.inne}</Text> : null}
            {czesci.co ? sekcja('co', '📌', 'CO SIĘ STAŁO', KOL.niebieski, <Text>{akcentuj(Text, czesci.co)}</Text>) : null}
            {czesci.co ? linia('l1') : null}
            {czesci.kroki.length ? sekcja('kr', '👣', 'KROKI', KOL.zolty, czesci.kroki.map((k, n) => <Text key={`k${n}`}>{'• '}{akcentuj(Text, k)}</Text>)) : null}
            {czesci.kroki.length ? linia('l2') : null}
            {czesci.musze ? sekcja('mu', '✅', 'CZY MUSZĘ COŚ ZROBIĆ?', KOL.rozowy, <Text>{akcentuj(Text, czesci.musze)}</Text>) : null}
            {czesci.musze ? linia('l3') : null}
            {czesci.slowa.length
              ? sekcja('sl', '📚', 'SŁOWA DO ZAPAMIĘTANIA', KOL.niebieski, czesci.slowa.map((sl, n) => (
                  <Text key={`w${n}`}>{'• '}<Text color={KOL.akcent} weight="semibold">{sl.termin}</Text>{sl.znaczy ? ` - ${sl.znaczy}` : ''}</Text>
                )))
              : null}
            <Text color="subtle" size="footnote">{`📚 Poznane słowa: ${ileSlow}`}</Text>
            <Box flexDirection="row" columnGap="sm" rowGap="xs" flexWrap="wrap">
              <Button key="nowe" label="🔄 Wyjaśnij najnowsze" onPress={() => startWyjasnij($, false)} />
              <Button key="star" label="← Starsze" onPress={() => update($, ogladany, n => Math.max(0, n - 1))} />
              <Button key="now" label="Nowsze →" onPress={() => update($, ogladany, n => Math.min(wszystkie.length - 1, n + 1))} />
              <Button key="dok" label="Dokładniej (droższe)" onPress={() => startWyjasnij($, true)} />
              <Button
                key="wyc"
                label="Wyczyść historię"
                onPress={async () => {
                  await $.store.set(K_HISTORIA, [])
                  await update($, historia, () => [])
                  await update($, ogladany, () => 0)
                }}
              />
            </Box>
          </Box>
        )}
      </Box>
    )
  })
}
