// pasek-kierownika — karta nad polem wpisywania (aplikacja desktopowa), układ B8.4 (użytkownik 09.12), 3 rzędy:
// rząd 1: przycisk Progress (ikona niebieska) z danymi sesji „3 pyt. 1h 12m 5,88$ (23% z 5h) · 1,90$ (koszt ostatniej tury, bez „ost.” od 0.3.76) · C 99%”
//   (·N = subagenci w pracy, żółte „zgoda” = któryś czeka na Twoją zgodę; panel: etap z docs/STAN.md, subagenci, Postęp, historia tur z tokenami, zgody, kontekst z tabelą tokenów)
// rząd 2 (obramowane pigułki): pasek kontekstu (pełny przy 30% okna = 300k przy 1M; niebieski od 15%, żółty od 20%, pomarańczowy od 25%, czerwony od 30%) + (% okna) + tokeny (bez „/okno” od 0.3.76) / 5h / 7d z resetem / cache
// rząd 3: Tools (ikona niebieska) · Explain (ikona żółta) · /end (ikona zielona, wyróżniony od 25%) · /clear (ikona szara, zielona po /end) · Continue · Do it (ikona + napis, żółte)
// Liczniki = zero tokenów. Explain: Haiku dostaje tylko polecenie, czynności i odpowiedź (historia + poznane słowa w $.store).
// End? usunięty w 0.3.41 (B11): zamiast pytania /clear pokazuje, że jest bezpieczny, gdy od ostatniego /end nie było nowego polecenia.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { AgentKarta, Agenci, Etap, Grzanie, H5Sesja, Liczniki, Naglowek, Odczyt, OkresTok, Paragon, Plik, Rozwin, Stan, StanSesji, Tokeny, Wpis, Zgoda } from '../types'

const PANEL_W = 'pasek-kierownika-wyjasnij'
const PANEL_E = 'pasek-kierownika-etap'
const MODEL_TANI = 'claude-haiku-5-5'
const PROG_END = 30 // pasek kontekstu pełny i czerwony
const PROG_SWIECI = 25 // B1: od tylu % /end jest wyróżniony (powyżej ~300 tys. każde wywołanie ~2× droższe)
// Do it (B12, tekst z planu 09.12): zgoda na jeden krok z ostatniej odpowiedzi; logowanie, hasła, płatności i okienka zgody zostają u użytkownika.
const ZROB_TO =
  'Do it: masz moją zgodę. Wykonaj sam to, co zaproponowałeś albo o co mnie prosiłeś w ostatniej odpowiedzi; ' +
  'gdy było tam pytanie o wybór, weź swoją rekomendację. Zgoda obejmuje tylko ten krok. ' +
  'Logowanie, hasła, płatności i okienka zgody zostaw mnie - zrób resztę i na końcu napisz jednym zdaniem, co zostało dla mnie. ' +
  'Jeśli w ostatniej odpowiedzi nie ma jasnej propozycji, zapytaj jednym zdaniem.'
// /end wpisany albo z przycisku (także jako skill pluginu rdzen:end)
// 0.3.74: także w treści wiadomości - „zapisz stan”, „zrób/wykonaj end” (Claude robi kroki /end w tej samej turze)
const TO_END = /^\s*\/(rdzen:)?end\b|<command-name>\/?(rdzen:)?end<\/command-name>|(^|[\s,.;:!?(„"])(zapisz\s+stan|(zrób|zrob|wykonaj|zróbmy|zrobmy|odpal|uruchom)\s+\/?end)(?![\p{L}\d])/iu
const NIEBIESKI = '#4c6ef5'
const ZIELONY = '#3fb950'
// Sesja: progi niższe niż przy limitach - cel to sesja do 30% kontekstu (od 30% świeci też Koniec).
// progi użytkownika 09.12 (wg opłacalności restartu): <15 zielony, 15-20 niebieski, 20-25 żółty, 25-30 pomarańczowy, od 30 czerwony
const SESJA_NIEBIESKI = 15
const SESJA_ZOLTY = 20
const SESJA_POMARANCZ = 25
const ZOLTY = '#e3b341'
const POMARANCZ = '#f0883e'
const K_HISTORIA = 'historia-wyjasnien'
const K_SLOWA = 'poznane-slowa'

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
// koszt sesji z cennika API (decyzja 09.12): suma kosztów tur; od = start sesji, inny start = nowa suma
const kosztApi = atom({ plugin: 'pasek-kierownika', key: 'kosztApi' } as const, null as { od: number; suma: number } | null)
const zgody = atom({ plugin: 'pasek-kierownika', key: 'zgody' } as const, [] as Zgoda[])
const pliki = atom({ plugin: 'pasek-kierownika', key: 'pliki' } as const, [] as Plik[])
// 0.4.0 światełko: zapisane = wynik sprawdzenia plików (przekaz + STAN po ostatniej wiadomości, git bez zmian), nie kolejność zdarzeń
const zapisane = atom({ plugin: 'pasek-kierownika', key: 'zapisane' } as const, false)
const turaTrwa = atom({ plugin: 'pasek-kierownika', key: 'turaTrwa' } as const, false)
const stanSesji = atom({ plugin: 'pasek-kierownika', key: 'stanSesji' } as const, 'idle' as StanSesji)
// praca w tle wg silnika (Stop: background_tasks) - bez subagentów, tych pilnuje $.agent.list
const tlo = atom({ plugin: 'pasek-kierownika', key: 'tlo' } as const, [] as string[])
const potwierdzWyczysc = atom({ plugin: 'pasek-kierownika', key: 'potwierdzWyczysc' } as const, false)
const grzanie = atom({ plugin: 'pasek-kierownika', key: 'grzanie' } as const, { klik: 0, do: null, podtrzymania: 0, cieplyDo: null } as Grzanie)
const tokeny = atom({ plugin: 'pasek-kierownika', key: 'tokeny' } as const, null as Tokeny | null)
// A12: przycisk Time Machine zwiększa licznik, time-machine słucha zapisu (state.set) i otwiera swój panel
const sygnalTM = atom({ plugin: 'pasek-kierownika', key: 'sygnalTM' } as const, 0)
const POTWIERDZ_TM = { plugin: 'time-machine', key: 'otwarciaSygnalem' } as const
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
// limity 5h i 7d (użytkownik 09.12): <50 zielony, 50-70 niebieski, 70-90 pomarańczowy, od 90 czerwony
function kolor5h(pct: number | null): string {
  if (pct == null) return 'inactive'
  if (pct >= 90) return 'error'
  if (pct >= 70) return POMARANCZ
  if (pct >= 50) return NIEBIESKI
  return ZIELONY
}
function kolorSesji(pct: number | null): string {
  if (pct == null) return 'inactive'
  if (pct >= PROG_END) return 'error'
  if (pct >= SESJA_POMARANCZ) return POMARANCZ
  if (pct >= SESJA_ZOLTY) return ZOLTY
  if (pct >= SESJA_NIEBIESKI) return NIEBIESKI
  return ZIELONY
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
  // Keep warm: silnik nie liczy forków - jego expiresAt nie może cofnąć odliczania po podtrzymaniu
  const cieply = (await read($, grzanie)).cieplyDo ?? 0
  const wygasa = pc.expiresAt != null ? Math.max(pc.expiresAt, cieply) : cieply || null
  await update($, liczniki, l => (l ? { ...l, cacheWygasa: wygasa, cacheTtl: pc.ttl === '5m' ? 5 * 60_000 : 60 * 60_000 } : l))
  alarmCache?.cancel() // przerysuj dokładnie w chwili wygaśnięcia
  const zostalo = (wygasa ?? 0) - (await $.clock.now())
  if (zostalo > 0) alarmCache = $.clock.after(zostalo + 500, () => void update($, tik, n => n + 1))
  await planujGrzanie($)
}

// ---------- Keep warm (mod b, 10.12) ----------
// Klik w ramkę cache = +1 h ciepłego cache. Tuż przed wygaśnięciem pasek wysyła ukryte pytanie $.model.fork
// (ta sama rozmowa, bez narzędzi): czyta cache, więc serwer odnawia jego ważność o pełny TTL.
// Koszt jednego podtrzymania = odczyt całego kontekstu z cache (~10% ceny wejścia) + kilka tokenów.
// Licznik kliknięć (indeks górny ¹²³) kasuje się po nowym poleceniu lub komendzie.
const GORNE = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const gorny = (n: number) => String(n).split('').map(c => GORNE[Number(c)]).join('')
const ZAPAS_GRZANIA = 90_000 // podtrzymanie 1,5 min przed wygaśnięciem
let alarmGrzania: { cancel: () => void } | undefined
async function planujGrzanie($: EngineInterface) {
  alarmGrzania?.cancel()
  alarmGrzania = undefined
  const g = await read($, grzanie)
  const l = await read($, liczniki)
  const teraz = await $.clock.now()
  if (!g.do || g.do <= teraz || !l?.cacheWygasa || l.cacheWygasa <= teraz) return
  if (g.do <= l.cacheWygasa) return // cache i tak dożyje do celu
  alarmGrzania = $.clock.after(Math.max(1_000, l.cacheWygasa - teraz - ZAPAS_GRZANIA), () => void podtrzymaj($))
}
async function podtrzymaj($: EngineInterface) {
  try {
    const g = await read($, grzanie)
    const teraz = await $.clock.now()
    if (!g.do || g.do <= teraz) return
    // bez effort: inny poziom niż sesji zapisałby cały kontekst od nowa zamiast go odczytać
    const r = await $.model.fork({ prompt: 'Podtrzymanie cache przez pasek. Nie masz narzędzi. Odpowiedz od razu jednym słowem: ok' })
    const odc = 'usage' in r ? (r.usage?.cache_read_input_tokens ?? 0) : 0
    await dziennik($, `grzanie: ${r.isAnswered ? 'ok' : r.reason} odczyt ${odc}`)
    if (r.isAnswered && odc > 0) {
      const ttl = (await read($, liczniki))?.cacheTtl ?? 60 * 60_000
      await update($, grzanie, x => ({ ...x, podtrzymania: x.podtrzymania + 1, cieplyDo: teraz + ttl }))
      await update($, liczniki, l => (l ? { ...l, cacheWygasa: teraz + ttl } : l))
      await update($, tik, n => n + 1)
      await planujGrzanie($)
    } else {
      // nieudany fork (np. trwa tura, która i tak grzeje cache): ponów za minutę, póki cache żyje
      const zyje = ((await read($, liczniki))?.cacheWygasa ?? 0) > (await $.clock.now())
      if (zyje) {
        alarmGrzania?.cancel()
        alarmGrzania = $.clock.after(60_000, () => void podtrzymaj($))
      } else {
        await update($, grzanie, () => ({ klik: 0, do: null, podtrzymania: 0, cieplyDo: null }))
        $.ui.toast(`Keep warm przerwane: ${r.isAnswered ? 'cache nie został odczytany' : r.reason}`)
      }
    }
  } catch (err) {
    void dziennik($, `grzanie: ${String(err).slice(0, 200)}`)
  }
}
async function dodajGodzine($: EngineInterface) {
  const l = await read($, liczniki)
  const teraz = await $.clock.now()
  if (!l?.cacheWygasa || l.cacheWygasa <= teraz) {
    $.ui.toast('Cache już wygasł - Keep warm działa tylko na żywym cache (następna odpowiedź zapisze go od nowa).')
    return
  }
  await update($, grzanie, g => ({ ...g, klik: g.klik + 1, do: Math.max(g.do ?? 0, l.cacheWygasa ?? teraz) + 60 * 60_000 }))
  await planujGrzanie($)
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
  let git = stary?.git ?? false
  if (!stary) {
    const cwd = await $.session.cwd()
    projekt = cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? cwd
    try {
      const r = await $.process.run(['git', 'branch', '--show-current'], { cwd })
      galaz = r.exitCode === 0 && r.stdout.trim() ? r.stdout.trim() : null
      const w = await $.process.run(['git', 'rev-parse', '--is-inside-work-tree'], { cwd })
      git = w.exitCode === 0 && w.stdout.trim() === 'true'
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
    git,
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
// koszt w $ z tokenów: odczyt cache, zapis cache (× 2 przy cache 1 h, × 1,25 przy 5 min), wejście, wyjście
function kosztTok(t: { odc: number; zap: number; in: number; out: number }, model: string, mZap = 2): number {
  const c = cenyModelu(model)
  return (t.odc * c.odc + t.zap * c.in * mZap + t.in * c.in + t.out * c.out) / 1e6
}
// A4: kwoty po polsku „0,92 $” (panele); rząd 1 paska zwarty „0,92$” (B8.4)
const zl = (n: number) => `${n.toFixed(2).replace('.', ',')} $`
const zlK = (n: number) => `${n.toFixed(2).replace('.', ',')}$`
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
  const kroki: string[] = []
  let sekcja = ''
  for (const l of tekst.split(/\r?\n/)) {
    const nag = l.match(/^#+\s*(.+)/)
    if (nag) {
      sekcja = (nag[1] ?? '').toLowerCase()
      continue
    }
    const punkt = l.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)/)?.[1] // punkty z myślnikiem albo numerowane („1.”, „2)”)
    if (!punkt) continue
    if (sekcja.startsWith('następny krok')) {
      if (!nastepny) nastepny = punkt
      if (kroki.length < 3) kroki.push(punkt)
    }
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
  // A10: bez backticków i pogrubień (Progress to tekst dla człowieka, nie Markdown)
  const bez = (t: string) => t.replace(/\*\*|`/g, '').trim()
  // Etap (09.12): tylko pierwsze zdanie „Fazy” (dalej bywają wersje i dziennik zmian)
  const fazaKrotka = bez(faza).split(/(?<=[.;])\s|\s-\s(?=[A-ZĄĆĘŁŃÓŚŹŻ0-9])/)[0]?.replace(/[.;]$/, '') ?? ''
  return { faza: fazaKrotka || bez(faza), nastepny: bez(nastepny) || 'nie podano', kroki: kroki.map(bez), decyzje, plik, cel, statusy }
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
// Diagnostyka tylko do dziennika debugowania (claude --debug), bez plików i bez wpisu w czacie (A11).
// ---------- światełko (0.4.0) ----------
// Czas ostatniej wiadomości użytkownika i folder startu sesji: w $.store z id sesji (przetrwa wznowienie procesu i przeładowanie moda).
const kluczWiad = async ($: EngineInterface) => `ostatniaWiad:${await $.session.id()}`
const kluczStart = async ($: EngineInterface) => `startCwd:${await $.session.id()}`
// Sprawdzenie zapisu bez tokenów: Python szuka w górę od folderu startu sesji docs/STAN.md (albo STAN.md),
// podaje czasy zmian przekazu i STAN oraz niezapisane zmiany w git (śledzone pliki + nowy przekaz/STAN).
const KOD_ZAPISU = `import sys,json,subprocess,pathlib
p=pathlib.Path(sys.argv[1]).resolve()
r=next((d for d in [p,*p.parents][:8] if (d/"docs"/"STAN.md").is_file() or (d/"STAN.md").is_file()),None)
if r is None:
 print(json.dumps({"root":None}));sys.exit()
def mt(*c):
 for x in c:
  f=r/x
  if f.is_file(): return [x,f.stat().st_mtime*1000]
 return [None,None]
pz=mt("docs/przekaz.md","przekaz.md");st=mt("docs/STAN.md","STAN.md")
o={"root":str(r),"przekaz":pz[1],"stan":st[1],"git":False,"zmiany":[]}
try:
 g=subprocess.run(["git","-C",str(r),"status","--porcelain","--untracked-files=no"],capture_output=True,text=True,timeout=20)
 if g.returncode==0:
  o["git"]=True
  w=[l[3:] for l in g.stdout.splitlines() if l.strip()]
  n=subprocess.run(["git","-C",str(r),"status","--porcelain","--",*[x for x in (pz[0],st[0]) if x]],capture_output=True,text=True,timeout=20)
  w+=[l[3:] for l in n.stdout.splitlines() if l.startswith("??")]
  o["zmiany"]=w[:5]
except Exception: pass
print(json.dumps(o))`
type WynikZapisu = { root: string | null; przekaz?: number | null; stan?: number | null; git?: boolean; zmiany?: string[] }
// Zapisane = przekaz i STAN zmienione po ostatniej wiadomości użytkownika + w git nic niezapisanego
// (bez git: żaden plik projektu nie był edytowany po przekazie).
function czyZapisane(w: WynikZapisu, ostatniaWiad: number, edycje: Plik[]): boolean {
  if (!w.root || w.przekaz == null || w.stan == null) return false
  if (w.przekaz < ostatniaWiad || w.stan < ostatniaWiad) return false
  if (w.git) return (w.zmiany ?? []).length === 0
  const korzen = w.root.replace(/\\/g, '/').toLowerCase()
  return !edycje.some(p => p.czas > (w.przekaz ?? 0) + 2000 && p.sciezka.replace(/\\/g, '/').toLowerCase().startsWith(korzen))
}
let sprawdzam = false
async function sprawdzZapis($: EngineInterface): Promise<void> {
  if (sprawdzam) return
  sprawdzam = true
  try {
    const f = await folderPluginu($)
    const start = String((await $.store.get(await kluczStart($))) ?? (await $.session.cwd()))
    const r = await $.process.run([f.python, '-I', '-X', 'utf8', '-c', KOD_ZAPISU, start], { cwd: start, timeoutMs: 45_000 })
    if (r.exitCode !== 0) throw new Error(r.stderr?.slice(0, 200) ?? `kod ${r.exitCode}`)
    const w = JSON.parse((r.stdout ?? '').trim().split(/\r?\n/).pop() ?? '{}') as WynikZapisu
    const wiad = Number((await $.store.get(await kluczWiad($))) ?? 0)
    const tak = czyZapisane(w, wiad, await read($, pliki))
    await update($, zapisane, () => tak)
    void dziennik($, `zapis: ${tak} ${JSON.stringify(w).slice(0, 300)} wiad=${wiad}`)
  } catch (err) {
    await update($, zapisane, () => false)
    void dziennik($, `zapis: ${String(err).slice(0, 200)}`)
  } finally {
    sprawdzam = false
  }
}
const odm = (n: number, f: [string, string, string]) => `${n} ${n === 1 ? f[0] : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? f[1] : f[2]}`
type Swiatlo = { kolor: string; tekst: string }
// Kolejność: czeka na ciebie > pracuje > w tle > zapisane > niezapisane (użytkownik 19.12: zielony = zapisane, niebieski = niezapisane)
function swiatlo(d: { stan: StanSesji; tura: boolean; czekaja: number; agenci: number; tlo: string[]; zapisane: boolean }): Swiatlo {
  if (d.stan === 'waiting' || d.czekaja > 0) return { kolor: ZOLTY, tekst: 'czeka na ciebie' }
  if (d.tura) return { kolor: 'error', tekst: 'pracuje' }
  if (d.agenci > 0 || d.tlo.length > 0) {
    const ile = (t: RegExp) => d.tlo.filter(x => t.test(x)).length
    const pol = ile(/shell|bash/i)
    const mon = ile(/monitor/i)
    const inne = d.tlo.length - pol - mon
    const czesci = [
      d.agenci ? odm(d.agenci, ['subagent', 'subagenty', 'subagentów']) : '',
      pol ? odm(pol, ['polecenie', 'polecenia', 'poleceń']) : '',
      mon ? odm(mon, ['monitor', 'monitory', 'monitorów']) : '',
      inne ? odm(inne, ['zadanie', 'zadania', 'zadań']) : '',
    ].filter(Boolean)
    return { kolor: POMARANCZ, tekst: `w tle: ${czesci.join(', ')}` }
  }
  if (d.zapisane) return { kolor: ZIELONY, tekst: 'zapisane' }
  return { kolor: NIEBIESKI, tekst: 'niezapisane' }
}

async function dziennik($: EngineInterface, s: string) {
  $.ui.log(`pasek-kierownika: ${s}`, { to: 'debug' })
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
const SKRYPT_P = 'scripts/progress.py'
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
// ---------- B9: tokeny okresów (progress.py tokeny), tylko przy rozwiniętej karcie, wynik ważny 10 min ----------
const TOKENY_WAZNE = 10 * 60_000
let tokenyTrwa = false
async function odswiezTokeny($: EngineInterface, wymus = false) {
  if (tokenyTrwa) return
  const teraz = await $.clock.now()
  const stare = await read($, tokeny)
  if (!wymus && stare && teraz - stare.at < TOKENY_WAZNE) return
  tokenyTrwa = true
  try {
    const cwd = await $.session.cwd()
    const f = await folderPluginu($)
    const r = await $.process.run([f.python, '-I', '-X', 'utf8', `${f.root}/${SKRYPT_P}`, 'tokeny', '--id', await $.session.id()], { cwd, timeoutMs: 90_000 })
    const okresy = r.exitCode === 0 ? (JSON.parse(r.stdout) as Record<string, OkresTok>) : null
    await update($, tokeny, () => ({ at: teraz, okresy, blad: okresy ? '' : (r.stderr || 'brak wyniku').slice(0, 200) }))
    // rząd 1 = ta sama liczba co „Ta sesja” w karcie (zapis całej sesji, także sprzed restartu); dalej tury dopisują się same
    const st = (await read($, liczniki))?.start
    if (okresy?.sesja && st != null) await update($, kosztApi, () => ({ od: st, suma: sumaOkresu(okresy.sesja!).koszt }))
  } catch (err) {
    await update($, tokeny, () => ({ at: teraz, okresy: null, blad: String(err).slice(0, 200) }))
  } finally {
    tokenyTrwa = false
  }
}
// suma okresu: tokeny [odczyt, zapis, wejście, wyjście] i koszt wg CENY (zapis cache liczony jak 1 h - tak pracuje plan)
function sumaOkresu(o: OkresTok): { t: number[]; koszt: number; k: number[] } {
  const t = [0, 0, 0, 0]
  const k = [0, 0, 0, 0]
  for (const [model, w] of Object.entries(o.modele)) {
    const c = cenyModelu(model)
    const stawki = [c.odc, c.in * 2, c.in, c.out]
    for (let i = 0; i < 4; i++) {
      t[i] = (t[i] ?? 0) + (w[i] ?? 0)
      k[i] = (k[i] ?? 0) + ((w[i] ?? 0) * (stawki[i] ?? 0)) / 1e6
    }
  }
  return { t, koszt: k.reduce((a, b) => a + b, 0), k }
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
  const spokoj = r ? /W tle: nic/i.test(r.podsumowanie) : false
  const maSzcz = (r?.sekcje.length ?? 0) > 0
  if (!otwarte || !maSzcz) {
    return (
      <Box key="postep" flexDirection="column" rowGap="xs" borderStyle="round" borderColor={spokoj ? 'promptBorder' : KOLP.zolty} paddingX="sm" paddingY="xs">
        <Box flexDirection="row" alignItems="center" columnGap="sm">
          <Text color={KOLP.niebieski} weight="semibold">📈 Teraz</Text>
          <Text color="subtle" size="caption">{o ? o.at : 'czytam…'}</Text>
          <Box flexGrow={1} />
          <Button key="odswiez" label="🔄" onPress={() => odswiezPostep($)} />
          {maSzcz ? <Button key="rozwin-p" label="Szczegóły ▾" onPress={() => przelacz($, 'postep')} /> : null}
        </Box>
        {o?.isError ? <Text color="error" size="footnote">{skroc(o.text, 160)}</Text> : null}
        {r && r.podsumowanie ? <Text size="footnote" color={spokoj ? 'subtle' : undefined}>{`${spokoj ? '😌' : '⚙️'} ${skroc(r.podsumowanie, 160)}`}</Text> : null}
      </Box>
    )
  }
  return (
    <Box key="postep" flexDirection="column" rowGap="md">
      <Box flexDirection="row" alignItems="center" columnGap="sm">
        <Text color={KOLP.niebieski} weight="semibold">📈 Teraz</Text>
        <Text color="subtle" size="caption">{o ? `odczyt ${o.at}` : 'czytam…'}</Text>
        <Box flexGrow={1} />
        <Button key="odswiez" label="🔄 Odśwież" onPress={() => odswiezPostep($)} />
        <Button key="rozwin-p" label="Zwiń ▴" onPress={() => przelacz($, 'postep')} />
      </Box>
      {o?.isError && <Text color="error">{o.text}</Text>}
      {r && r.podsumowanie ? (
        <Text size="footnote">{`${spokoj ? '😌' : '⚙️'} ${r.podsumowanie}`}</Text>
      ) : null}
      {r?.sekcje.map((sek, n) => (
        <Box key={`s${n}`} flexDirection="column" rowGap="sm">
          <Text color={n === 0 ? KOLP.zolty : KOLP.rozowy} weight="semibold">{`${n === 0 ? '📋' : '📌'} ${sek.tytul}`}</Text>
          {sek.grupy.map((g, m) =>
            g.punkty.length === 0 ? (
              <Text key={`g${m}`} size="footnote">{`• ${g.tytul}`}</Text>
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
    // B10: pod zakończoną turą jej tokeny i koszt (starsze paragony bez tych pól - bez linii)
    const tk = p.tok
    const linia = tk
      ? `odczyt ${tokD(tk.odc)} · zapis ${tokD(tk.zap)} · wejście ${tokD(tk.in)} · wyjście ${tokD(tk.out)} → ${zl(p.koszt ?? 0)}${p.trafienia != null ? ` · cache ${p.trafienia}%` : ''}${p.model ? ` · ${p.model}` : ''}`.replace(/(\d)\.(\d)/g, '$1,$2')
      : null
    return (
      <Box key={klucz} flexDirection="column">
        <Box flexDirection="row" alignItems="center" columnGap="xs">
          <Text color={kolorP}>●</Text>
          <Text size="footnote" weight="semibold" tabular>{godzina(p.od)}</Text>
          <Text size="caption" color={p.edycje ? KOLP.zolty : 'subtle'} tabular>{cz.join(' · ')}</Text>
          <Box flexGrow={1} flexShrink={1}><Text size="caption" color="subtle">{skroc(p.tekst ?? '', 50)}</Text></Box>
        </Box>
        {linia && !wToku ? <Text size="caption" color="subtle" tabular>{`   ${linia}`}</Text> : null}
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
  // B3: puste sekcje ukryte (pojawiają się, gdy jest treść)
  return {
    agenci: d.karty.length ? agenci : null,
    historia: d.paragony.length || d.tura || d.timeline ? historia : null,
    zgody: d.zgody.length ? zgody : null,
  }
}

// ---------- wygląd: Kontekst i cache, Aktywność plików (0.3.36, decyzje 9-11 z rozdz. 12) ----------
// Zero wywołań modelu: dane z liczników, naglowka, tool.call i store. Panelu zmian aplikacji mod nie otworzy (API nie sięga paneli desktopu, /diff tylko w terminalu) - 0.3.39.

function widokDodatkow(
  $: EngineInterface,
  ui: UI,
  d: { lic: Liczniki | null; nag: Naglowek | null; pliki: Plik[]; teraz: number; rozwin: Rozwin; tok: Tokeny | null },
) {
  const { Box, Text, Button } = ui
  const zwijana = (klucz: keyof Rozwin, ikona: string, tytul: string, kolorT: string, opis: string, tresc: RenderChildren) => (
    <Box key={klucz} flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        <Box flexDirection="row" alignItems="center" columnGap="xs" flexGrow={1} flexShrink={1}>
          <Text color={kolorT} weight="semibold">{`${ikona} ${tytul}`}</Text>
          <Text color="subtle" size="caption">{opis}</Text>
        </Box>
        <Button key={`rozwin-${klucz}`} label={d.rozwin[klucz] ? 'Zwiń ▴' : 'Pokaż ▾'} onPress={() => { if (klucz === 'kontekst' && !d.rozwin.kontekst) void odswiezTokeny($); return przelacz($, klucz) }} />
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
  // B9: tabela tokenów i kosztu dla okresów; pasek = udział kosztu (odczyt / zapis / wejście / wyjście)
  const KOL_UDZ = [KOLP.niebieski, KOLP.zolty, KOLP.szary, KOLP.rozowy]
  const NAZWY_UDZ = ['odczyt', 'zapis', 'wejście', 'wyjście']
  const NAZWY_OKR: [string, string][] = [['sesja', 'Ta sesja'], ['dzis', 'Dziś'], ['d7', '7 dni'], ['d30', '30 dni']]
  const przec = (s: string) => s.replace(/(\d)\.(\d)/g, '$1,$2')
  const tabelaTokenow = (
    <Box key="tabela-tok" flexDirection="column" rowGap="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        <Box flexGrow={1}><Text size="footnote" weight="semibold">Koszt (cena API)</Text></Box>
        <Button key="tok-odswiez" label="🔄" onPress={() => void odswiezTokeny($, true)} />
      </Box>
      {!d.tok ? <Text size="caption" color="subtle">Liczę z zapisów sesji na tym komputerze…</Text> : null}
      {d.tok && !d.tok.okresy ? <Text size="caption" color="error">{`Nie udało się policzyć: ${d.tok.blad}`}</Text> : null}
      {d.tok?.okresy
        ? NAZWY_OKR.map(([k, nazwa]) => {
            const o = d.tok?.okresy?.[k]
            if (!o) return null
            const s = sumaOkresu(o)
            const [odc = 0, zap = 0, wej = 0] = s.t
            const traf = odc + zap + wej > 0 ? Math.round((odc / (odc + zap + wej)) * 100) : null
            const udz = s.k.map(x => (s.koszt > 0 ? Math.round((x / s.koszt) * 100) : 0))
            // zaokrąglenia gubią 1-2%: ostatni niezerowy odcinek dopełnia pasek do 100
            const ost = udz.map(w => w > 0).lastIndexOf(true)
            if (ost >= 0) udz[ost] = Math.max(1, 100 - udz.reduce((a, w, i) => (i === ost ? a : a + w), 0))
            return (
              <Box key={`okr-${k}`} flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY="xs">
                {/* 0.3.84: nazwa jako zwykły tekst + odstęp, pasek o stałej wysokości bez tekstu w środku
                    (jak karty Tools i pasek Okno); tekst w zagnieżdżonym Boxie karty nie rysował się w aplikacji */}
                <Box flexDirection="row" alignItems="center" columnGap="xs">
                  <Text size="footnote" weight="semibold">{nazwa}</Text>
                  <Box flexGrow={1} />
                  <Text size="footnote" weight="semibold" tabular>{zl(s.koszt)}</Text>
                </Box>
                <Box flexDirection="row" width="100%" height={0.45} backgroundColor="promptBorder">
                  {udz.map((w, i) => (w > 0 ? <Box key={`u${i}`} width={`${w}%`} height="100%" backgroundColor={KOL_UDZ[i]} /> : null))}
                </Box>
                <Text size="caption" color="subtle" tabular>
                  {udz.map((w, i) =>
                    w > 0 ? (
                      <Text key={`k${i}`}>
                        <Text color={KOL_UDZ[i]}>■</Text>
                        {` ${NAZWY_UDZ[i]} ${zl(s.k[i] ?? 0)}   `}
                      </Text>
                    ) : null,
                  )}
                </Text>
                <Text size="caption" color="subtle" tabular>{`${o.sesje} ${o.sesje === 1 ? 'sesja' : 'sesji'} · ${o.tury} tur${traf != null ? ` · cache ${traf}%` : ''} · ${przec(tok(s.t.reduce((a, b) => a + b, 0)))} tokenów`}</Text>
              </Box>
            )
          })
        : null}
      {d.tok?.okresy ? <Text size="caption" color="subtle">Sesje z tego komputera (bez chmury), z subagentami; ceny z cennika API.</Text> : null}
    </Box>
  )
  const trescK = (
    <Box flexDirection="column" rowGap="xs">
      <Box flexDirection="row" alignItems="center" columnGap="xs">
        <Text size="footnote">Okno</Text>
        <Box flexDirection="row" flexGrow={1} height={0.45} backgroundColor="promptBorder">
          {ctx != null && ctx > 0 ? <Box width={`${Math.min(100, Math.max(1, ctx))}%`} height="100%" backgroundColor={ctx < 20 ? KOLP.zielony : ctx < 25 ? KOLP.niebieski : ctx < 30 ? KOLP.zolty : ctx < 40 ? POMARANCZ : 'error'} /> : null}
        </Box>
        <Text size="footnote" tabular>{`${l?.ctxTok != null ? tok(l.ctxTok) : '?'} z ${tok(l?.ctxOkno ?? 0)}${ctx != null ? ` (${ctx}%)` : ''}`}</Text>
      </Box>
      <Text size="footnote">{`Cache ${nag?.trafienia != null ? `${nag.trafienia}% trafień · ` : ''}${cachePoz != null && cachePoz > 0 ? `zostało ${odliczanie(cachePoz)}` : 'wygasł - następna odpowiedź zapisze go od nowa'}`}</Text>
      {tabelaTokenow}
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
      ))}    </Box>
  )

  return [
    zwijana('kontekst', '📊', 'Kontekst i cache', KOLP.niebieski, opisK, trescK),
    d.pliki.length ? zwijana('pliki', '📁', 'Aktywność plików', KOLP.zolty, opisP, trescP) : null, // B3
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
// komenda (/end, /rdzen:end) przychodzi jako znaczniki <command-name>: w Historii tur pokaż jej nazwę i argumenty
const tekstTury = (t: string): string => {
  const n = /<command-name>([\s\S]*?)<\/command-name>/.exec(t)
  if (!n) return t
  const a = /<command-args>([\s\S]*?)<\/command-args>/.exec(t)
  const arg = a?.[1]?.trim() ?? ''
  return `${(n[1] ?? '').trim()}${arg ? ' ' + arg : ''}`
}

export const register: Register = on => {
  let zegar = 0

  on('session.start', async ($, e, next) => {
    await update($, akcje, () => [])
    // 0.4.0: session.start przychodzi też przy wznowieniu procesu i przeładowaniu moda - folder startu zapisany raz na sesję,
    // stan „zapisane” liczony od nowa z plików
    try {
      const k = await kluczStart($)
      if ((await $.store.get(k)) == null) await $.store.set(k, await $.session.cwd())
    } catch (err) {
      void dziennik($, `światło start: ${String(err).slice(0, 200)}`)
    }
    void sprawdzZapis($)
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
      if (zegar % 4 === 0) {
        await odswiez($)
        // światło: zapis zrobiony poza turą (np. ręcznie w edytorze albo commit w terminalu) też się liczy
        if (!(await read($, turaTrwa))) void sprawdzZapis($)
      }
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
      // 0.3.82: powiadomienie o zadaniu w tle to nie polecenie - nie kasuje „bezpiecznie” ani /end w toku
      const automat = e.origin?.kind === 'task-notification'
      await update($, polecenie, () => e.text.slice(0, 500))
      await update($, akcje, () => [])
      // Keep warm: nowe polecenie samo odświeża cache - licznik kliknięć do zera
      if ((await read($, grzanie)).klik) { await update($, grzanie, () => ({ klik: 0, do: null, podtrzymania: 0, cieplyDo: null })); alarmGrzania?.cancel() }
      // 0.4.0: każda wiadomość użytkownika = nowa treść rozmowy, której nie ma w plikach → „niezapisane”,
      // aż przekaz i STAN zostaną zapisane po niej. Powiadomienie o zadaniu w tle to nie wiadomość.
      if (!automat) {
        await update($, zapisane, () => false)
        // osobno: błąd zapisu czasu nie może zatrzymać reszty (nagłówek, licznik pytań)
        void (async () => $.store.set(await kluczWiad($), await $.clock.now()))().catch(err => dziennik($, `ostatniaWiad: ${String(err).slice(0, 200)}`))
      }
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
        const blad = (wynik as { isError?: boolean } | undefined)?.isError
        if (blad) await liczTure($, p => ({ ...p, bledy: p.bledy + 1 }))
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

  // 0.4.0 światło: stan sesji od silnika (busy/waiting/idle). „busy” obejmuje też subagenta w tle,
  // więc „pracuje” bierze się z własnej flagi tury; „idle” zdejmuje ją, gdyby zgubił się turn.complete.
  on('session.state', async ($, e, next) => {
    try {
      await update($, stanSesji, () => e.status)
      if (e.status === 'idle') await update($, turaTrwa, () => false)
    } catch (err) {
      void dziennik($, `session.state: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // 0.4.0 światło: lista pracy w tle wprost od silnika na końcu każdej tury (polecenia, monitory, workflow).
  // Koniec zadania w tle budzi sesję powiadomieniem → nowa tura → nowy Stop z aktualną listą.
  on('classic.Stop', async ($, e, next) => {
    try {
      const l = (e.background_tasks ?? []).filter(t => !/subagent|agent/i.test(t.type)).map(t => t.type)
      await update($, tlo, () => l)
    } catch (err) {
      void dziennik($, `Stop: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  // Historia: „paragon” tury głównej sesji (subagenci mają własne tury z agentId - pomijamy)
  on('turn.start', async ($, e, next) => {
    try {
      if (!e.agentId) {
        await update($, turaTrwa, () => true)
        const p: Paragon = { turnId: e.turnId, tekst: maskuj(tekstTury(e.text).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 100), od: await $.clock.now(), ms: 0, narzedzia: 0, edycje: 0, bledy: 0, agenci: 0, powod: '' }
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
      // 0.4.0 światło: koniec tury głównej → sprawdź zapis w plikach (zero tokenów)
      await update($, turaTrwa, () => false)
      void sprawdzZapis($)
      // B10: tokeny tury liczone przed zapisem paragonu
      const t = tokenyZ(wynik)
      const nagT = await read($, naglowek)
      try {
        const p = await read($, tura)
        if (p) {
          const model = nagT?.model ?? ''
          const ttl = (await read($, liczniki))?.cacheTtl
          const tk = { odc: t.todc, zap: t.tzap, in: t.tin, out: t.tout }
          const gotowy: Paragon = { ...p, ms: e.durationMs, powod: e.isAborted ? 'aborted' : e.reason, tok: tk, koszt: kosztTok(tk, model, ttl === 5 * 60_000 ? 1.25 : 2), trafienia: trafieniaZ(wynik), model }
          await update($, paragony, l => [...l, gotowy].slice(-MAKS))
          const st = (await read($, liczniki))?.start
          const kaP = await read($, kosztApi)
          if (st != null && kaP && kaP.od === st) await update($, kosztApi, () => ({ od: st, suma: kaP.suma + (gotowy.koszt ?? 0) }))
          // nowa sesja albo restart: bazę bierzemy z zapisu sesji (wymuszone przeliczenie, raz)
          else if (st != null) void odswiezTokeny($, true)
          await update($, tura, () => null)
        }
      } catch (err) {
        void dziennik($, `paragon: ${String(err).slice(0, 200)}`)
      }
      await update($, odpowiedz, () => (wynik.text ?? '').slice(0, 3000))
      await odswiezNaglowek($, {
        ostatnia: await $.clock.now(),
        trafienia: trafieniaZ(wynik) ?? nagT?.trafienia ?? null,
        tokOdczyt: (nagT?.tokOdczyt ?? 0) + t.todc,
        ost: { odc: t.todc, zap: t.tzap, in: t.tin, out: t.tout },
        tokZapis: (nagT?.tokZapis ?? 0) + t.tzap,
        tokIn: (nagT?.tokIn ?? 0) + t.tin,
        tokOut: (nagT?.tokOut ?? 0) + t.tout,
      })
      // Kontekst i cache (09.12): wiersz „Ta sesja” ma być świeży po każdej odpowiedzi
      await update($, tokeny, s => (s ? { ...s, at: 0 } : s))
      if ((await read($, rozwin))?.kontekst) void odswiezTokeny($)
      await odswiez($)
      await odswiezEtap($)
      // A3: progress.py tylko przy otwartym panelu Progress (zamknięty odświeża się przy kliknięciu)
      try {
        if ((await $.ui.panes()).some(p => p.id === PANEL_E || p.id === PANEL_P)) void odswiezPostep($)
      } catch {}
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
        <Box key={klucz} flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY={0.45}>
          <Text color={k} size="footnote">●</Text>
          <Text size="footnote" weight="semibold" tabular>{nazwa}</Text>
          <Text size="footnote" weight="semibold" color={k} tabular>{`(${pct == null ? '?' : `${Math.round(pct)}%`})`}</Text>
          {opis ? <Text size="footnote" color="subtle" tabular>{opis}</Text> : null}
        </Box>
      )
    }

    // kontekst: pasek (tło + wypełnienie z dwóch Boxów; dokumentacja modów zaleca to do poziomu zużycia zamiast Progress).
    // Pełny przy PROG_END% okna (300k przy 1M) - wtedy też czerwony; tokeny mogą rosnąć dalej, pasek stoi pełny.
    const sesja = (k: string) => {
      const pelny = (l?.ctxOkno ? (l.ctxOkno * PROG_END) / 100 : 0) || 300_000
      // pełne procenty: silnik odrzuca szerokość z ułamkiem („30.864%”) i wtedy nie rysuje całego paska
      const wyp = l?.ctxTok != null ? Math.round(Math.min(100, Math.max(0, (l.ctxTok / pelny) * 100))) : 0
      return (
        <Box key="ctx" flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY={0.45}>
          <Box width={5} height={0.45} flexShrink={0} backgroundColor="promptBorder">
            <Box width={`${wyp}%`} height="100%" backgroundColor={k} />
          </Box>
          <Text size="footnote" weight="semibold" color={k} tabular>{`(${l?.ctxPct == null ? '?' : `${Math.round(l.ctxPct)}%`})`}</Text>
          <Text size="footnote" color="subtle" tabular>{tys(l?.ctxTok ?? null)}</Text>
        </Box>
      )
    }

    // ile % limitu 5h zużyła ta sesja (od jej początku, jak czas sesji)
    const ag = await read($, agenci)
    const h5s = await read($, h5sesja)
    const h5Tej = h5s && l && h5s.od === l.start ? `${zuzyte5h(h5s)} z 5h` : null
    // ile limitu 5h zjadła ta sesja: od 15% żółty, od 30% czerwony (propozycja przyjęta 09.12)
    const h5TejPct = h5s ? h5s.zebrane + Math.max(0, h5s.ostatni - h5s.start) : 0
    const h5TejKolor = h5TejPct >= 30 ? 'error' : h5TejPct >= 15 ? ZOLTY : 'subtle'

    // cache: tylko ile minut zostało (długość okna 1 h / 5 min nie jest pokazywana)
    const gz = await read($, grzanie)
    const cachePozostalo = l?.cacheWygasa ? Math.max(0, l.cacheWygasa - teraz) : null
    const cacheKolor = (cachePozostalo ?? 0) > 0 ? ZIELONY : 'warning'

    // rząd 1 (B8.4): „3 pyt. 1h 12m 5,88$ (23% z 5h) · ost. 1,90$ · C 99%” na przycisku Progress
    const mZap = l?.cacheTtl === 5 * 60_000 ? 1.25 : 2
    const o = nag?.ost
    const ka = await read($, kosztApi)
    const kosztS = ka && l && ka.od === l.start ? ka.suma : null
    const sesjaTxt = [`${nag?.polecen ?? 0} pyt.${l ? ` ${czas(teraz - l.start)}` : ''}`, kosztS != null ? zlK(kosztS) : null]
      .filter(Boolean)
      .join(' ')
    const dane = sesjaTxt
    const ostK = o ? kosztTok(o, nag?.model ?? '', mZap) : null
    const ostTxt = ostK != null ? zlK(ostK) : null
    // kolory warunkowe (09.12): zielony = tanio/OK, żółty = uważaj, czerwony = działaj
    // ost. (użytkownik 09.12): <1 $ zielony, 1-2 niebieski, 2-5 żółty, 5-7 pomarańczowy, od 7 czerwony
    const ostKolor = ostK == null ? 'subtle' : ostK >= 7 ? 'error' : ostK >= 5 ? POMARANCZ : ostK >= 2 ? ZOLTY : ostK >= 1 ? NIEBIESKI : ZIELONY
    const wazne = ctx >= PROG_SWIECI // B1: /end wyróżniony od 25%
    // 0.4.0 światło w drugim rzędzie; „bezpiecznie” przy koszu = to samo co zielone światło
    const sw = swiatlo({ stan: await read($, stanSesji), tura: await read($, turaTrwa), czekaja: ag.czekaja.length, agenci: ag.aktywne, tlo: await read($, tlo), zapisane: await read($, zapisane) })
    const bezpiecznyClear = sw.kolor === ZIELONY
    const lampka = (
      <Box key="swiatlo" flexDirection="row" alignItems="center" columnGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY={0.45}>
        <Text color={sw.kolor} size="footnote">●</Text>
        <Text size="footnote" weight="semibold" color={sw.kolor}>{sw.tekst}</Text>
      </Box>
    )
    // ikony: jednobarwne znaki Unicode (kolor da się nadać tylko im, nie emoji); label = nazwa przycisku
    const ikona = (znak: string, k: string) => <Text color={k}>{znak}</Text>
    // przyciski z samą ikoną: emoji jak w makiecie (wybór użytkownika 09.12), odstęp en-space po bokach = równa szerokość
    const ikonaE = (znak: string) => <Text>{` ${znak} `}</Text>

    return (
      <Box flexDirection="column" rowGap="xs" borderStyle="round" borderColor="promptBorder" paddingX="md" paddingY="sm">
        <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="xs" rowGap={1.3}>
          <Button key="etap" label="Progress" onPress={async () => { void odswiezEtap($); void odswiezPostep($); if ((await read($, rozwin)).kontekst) void odswiezTokeny($); const o = await $.ui.open({ id: PANEL_E, title: 'Progress', focus: true }); await dziennik($, `etap open: ${JSON.stringify(o)}`) }}>
            {ikona('▤', NIEBIESKI)}
            <Text color="subtle" tabular>{` ${dane}`}</Text>
            {h5Tej && l?.koszt != null ? <Text color={h5TejKolor} tabular>{` (${h5Tej})`}</Text> : null}
            {ag.aktywne > 0 ? <Text color={ag.czekaja.length ? ZOLTY : 'subtle'} tabular>{` ·${ag.aktywne}${ag.czekaja.length ? ' zgoda' : ''}`}</Text> : null}
          </Button>
          {ostTxt ? (
            <Box key="ost" flexDirection="row" alignItems="center" borderStyle="round" borderColor="promptBorder" paddingX="sm" paddingY={0.45}>
              <Text color={ostKolor} size="footnote" weight="semibold" tabular>{ostTxt}</Text>
            </Box>
          ) : null}
          {cachePozostalo != null ? (
            <Button key="cache" label={`Keep warm: +1 h cache${gz.klik ? ` (dodano ${gz.klik} h)` : ''}`} onPress={() => dodajGodzine($)}>
              <Text color="subtle" tabular>cache</Text>
              {nag?.trafienia != null ? <Text color={nag.trafienia >= 90 ? ZIELONY : nag.trafienia >= 70 ? ZOLTY : 'error'} tabular>{` ${nag.trafienia}%`}</Text> : null}
              <Text color={cachePozostalo <= 0 ? 'warning' : cachePozostalo <= 5 * 60_000 ? 'error' : cachePozostalo <= 15 * 60_000 ? ZOLTY : ZIELONY} tabular>{` (${odliczanie(cachePozostalo)})`}</Text>
              {gz.klik ? <Text color={ZIELONY}>{gorny(gz.klik)}</Text> : null}
            </Button>
          ) : null}
        </Box>
        <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="xs" rowGap={0.45}>
          {lampka}
          {l ? (
            [
              sesja(kolorSesji(l.ctxPct)),
              // po /clear (kontekst nieznany) silnik podaje stare 5h/7d z ostatniej odpowiedzi tej sesji - nie pokazuj ich
              l.ctxPct == null ? null : chip('h5', '5h', l.h5Pct, reset(l.h5Reset), kolor5h(l.h5Pct)),
              l.ctxPct == null ? null : chip('tydz', '7d', l.tydzPct, reset(l.tydzReset), kolor5h(l.tydzPct)),
            ]
          ) : (
            <Text color="subtle">liczniki pojawią się po pierwszej odpowiedzi</Text>
          )}
        </Box>
        <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap="xs" rowGap={1.3}>
          <Button key="narzedzia" label="Tools" onPress={async () => { const o = await $.ui.open({ id: PANEL_N, title: 'Tools', focus: true }); await dziennik($, `narzedzia open: ${JSON.stringify(o)}`) }}>{ikonaE('🔧')}</Button>
          <Button key="wyjasnij" label="Explain" onPress={() => startWyjasnij($, false)}>{ikonaE('💡')}</Button>
          <Button key="end" label="/end" variant={wazne ? 'primary' : 'secondary'} onPress={() => poKliknieciu($, () => uruchom($, ['end', 'rdzen:end']))}>
            {ikonaE('💾')}
            {wazne ? <Text>{pora ? ' zapisz i /clear' : ' zapisz'}</Text> : null}
          </Button>
          <Button key="wyczysc" label="/clear" onPress={() => wpisz($, '/clear')}>
            {ikonaE('🗑️')}
            {bezpiecznyClear ? <Text color={ZIELONY}> bezpiecznie</Text> : null}
          </Button>
          <Button key="dzialamy" label="Continue" onPress={() => poKliknieciu($, () => wyslij($, 'Działamy dalej'))}>
            <Text color={ZOLTY}>▶️ Continue</Text>
          </Button>
          <Button key="zrob-to" label="Do it" onPress={() => poKliknieciu($, () => wyslij($, ZROB_TO))}>
            <Text color={ZOLTY}>✅ Do it</Text>
          </Button>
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
    // A12: Time Machine otwiera się sygnałem (licznik w stanie paska); bez odpowiedzi w 3 s - jak dawniej komenda /timeline.
    // Przycisk tylko w repozytorium git (poza nim Time Machine nie robi zdjęć).
    const timeline = (await read($, naglowek))?.git
      ? () =>
          poKliknieciu($, async () => {
            const przed = (await $.state.get(POTWIERDZ_TM)).value ?? 0
            await update($, sygnalTM, n => n + 1)
            await new Promise<void>(ok => $.clock.after(3000, () => ok()))
            if (((await $.state.get(POTWIERDZ_TM)).value ?? 0) === przed) await uruchom($, ['timeline', 'time-machine:timeline'])
          })
      : undefined
    const r = widokRdzenia($, ui, { karty: await read($, karty), paragony: await read($, paragony), tura: await read($, tura), zgody: await read($, zgody), teraz: await $.clock.now(), rozwin: rw, timeline })
    const tabelkaPostepu = widokPostepu($, ui, await read($, postep), rw.postep)
    const dodatkiW = widokDodatkow($, ui, { lic: await read($, liczniki), nag: await read($, naglowek), pliki: await read($, pliki), teraz: await $.clock.now(), rozwin: rw, tok: await read($, tokeny) })
    // Kolejność (użytkownik, 09.12): Etap → Subagenci → Postęp → Następny krok → Historia tur → Kontekst i cache → Aktywność plików → Zgody (Inne czaty usunięte 09.12).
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
          {dodatkiW}
          {r.zgody}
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
          <Text size="heading" weight="bold">{skroc(et.faza, 90)}</Text>
          {et.cel ? <Text color="subtle" size="footnote">{`Cel: ${skroc(et.cel, 110)}`}</Text> : null}
        </Box>
        {r.agenci}
        {tabelkaPostepu}
        <Box flexDirection="column" rowGap="xs" borderStyle="round" borderColor={KOL.zolty} paddingX="sm" paddingY="xs">
          <Box flexDirection="row" alignItems="center" columnGap="xs">
            <Box flexGrow={1}><Text color={KOL.zolty} weight="semibold">{(et.kroki?.length ?? 0) > 1 ? '👉 Następne kroki' : '👉 Następny krok'}</Text></Box>
            {maSzczegoly ? <Button key="rozwin-e" label={rw.etap ? 'Zwiń ▴' : 'Statusy i decyzje ▾'} onPress={() => przelacz($, 'etap')} /> : null}
          </Box>
          {(et.kroki?.length ? et.kroki : [et.nastepny]).map((k, n) => (
            <Text key={`krok-${n}`} weight={n === 0 ? 'semibold' : undefined} color={n === 0 ? undefined : 'subtle'} size={n === 0 ? undefined : 'footnote'}>{`${n + 1}. ${skroc(k, 110)}`}</Text>
          ))}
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
        {dodatkiW}
        {r.zgody}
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
    const potwierdz = await read($, potwierdzWyczysc)
    // A7: szacunek „Dokładniej” = cały kontekst rozmowy (odczyt z cache, gdy żywy; inaczej zapis) + ~1,5k wyjścia
    const lw = await read($, liczniki)
    const nw = await read($, naglowek)
    const tokW = lw?.ctxTok ?? 0
    const cacheZywy = (lw?.cacheWygasa ?? 0) > (await $.clock.now())
    const dokKoszt = tokW ? kosztTok({ odc: cacheZywy ? tokW : 0, zap: cacheZywy ? 0 : tokW, in: 0, out: 1500 }, nw?.model ?? '', lw?.cacheTtl === 5 * 60_000 ? 1.25 : 2) : null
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
              <Button key="star" label="← Starsze" dimColor={i <= 0} onPress={() => update($, ogladany, n => Math.max(0, n - 1))} />
              <Button key="now" label="Nowsze →" dimColor={i >= wszystkie.length - 1} onPress={() => update($, ogladany, n => Math.min(wszystkie.length - 1, n + 1))} />
              <Button key="dok" label={dokKoszt != null ? `Dokładniej (~${zlK(dokKoszt)})` : 'Dokładniej (droższe)'} onPress={() => startWyjasnij($, true)} />
              <Button
                key="wyc"
                label={potwierdz ? `Usunąć ${wszystkie.length} ${wszystkie.length === 1 ? 'wyjaśnienie' : 'wyjaśnień'}? Kliknij ponownie` : 'Wyczyść historię'}
                onPress={async () => {
                  // A8: pierwsze kliknięcie tylko pyta, drugie usuwa
                  if (!(await read($, potwierdzWyczysc))) {
                    await update($, potwierdzWyczysc, () => true)
                    return
                  }
                  await update($, potwierdzWyczysc, () => false)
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
