// Strażnik kolizji: zanim Claude zmieni plik (Write, Edit, NotebookEdit), sprawdza, czy inna otwarta sesja
// zmieniła ten sam plik w ostatnich 30 min. Jeśli tak - tool.check zwraca „ask”: decyduje człowiek
// w zwykłym okienku zgody (także w trybie auto). Po zatwierdzeniu ta sama zmiana tamtej sesji nie pyta drugi raz.
// Na podstawie Collision Guard (nateherkai/claude-code-mods, MIT, (c) Nate Herk; LICENSE w folderze).
// Zmiany względem oryginału: pyta silnik (ask) zamiast własnego okienka; polskie teksty; bez trybu nagrywania.
// Zero tokenów: każda sesja trzyma mały rejestr zmienionych plików w ~/.claude/mods-data/straznik-kolizji/<id>.json
// i czyta rejestry innych przed zmianą pliku. Nic nie trafia do promptu.
// Doradczy: błąd samego sprawdzenia albo brak człowieka do zapytania (claude -p) przepuszcza zmianę.
// Znane luki: zmiany przez Bash/PowerShell nie są liczone; sesje w różnych worktree mają różne ścieżki, więc się nie zderzają (tak ma być).
import type { EngineInterface, Register } from 'claude-code'
import { czystyTytul, kolizja, MIN, nazwaPliku, nazwaSesji, normujSciezke, przytnij, temu, tytulZPolecenia, zywy, type Rejestr, type Trafienie } from './zasady.ts'

const PLIKOWE = new Map([['Write', 'file_path'], ['Edit', 'file_path'], ['MultiEdit', 'file_path'], ['NotebookEdit', 'notebook_path']])
const FOLDER = '/.claude/mods-data/straznik-kolizji'
const KOMENDA = 'kolizje'
const ustawienia = {
  wlaczony: true,
  oknoMin: 30, // zmiana innej sesji tak świeża się liczy
  zyjeMin: 15, // rejestr bez pulsu tak długo = sesja zamknięta
  pomin: ['/.claude/projects/', '/.claude/mods-data/'], // pamięć i dane modów: wiele sesji pisze tam celowo
}

const ja: Rejestr = { id: '', tytul: '', cwd: '', at: 0, koniec: false, pliki: {} }
let folder = ''
let zapisany = false
let maTytul = false // tytuł od silnika wygrywa z nazwą z polecenia
// „klucz|idInnej” → czas zmiany tamtej sesji, którą zatwierdziłeś; nowsza zmiana pyta znowu
const zatwierdzone = new Map<string, number>()
// trafienie z tool.check, czekające na wykonanie zmiany (tool.call rusza tylko po zgodzie)
const czeka = new Map<string, Trafienie>()

async function przygotuj($: EngineInterface): Promise<boolean> {
  if (folder) return true
  const dom = ((await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || '').replace(/\\/g, '/')
  if (!dom) return false
  ja.id = await $.session.id()
  ja.cwd = await $.session.cwd()
  const zapis = await $.store.get('ustawienia')
  if (zapis && typeof zapis === 'object') Object.assign(ustawienia, zapis)
  folder = dom + FOLDER
  return true
}

async function zapiszSwoj($: EngineInterface, koniec = false) {
  if (!ja.id || !folder) return
  const teraz = await $.clock.now()
  for (const [k, f] of Object.entries(ja.pliki)) if (teraz - f.at > 2 * ustawienia.oknoMin * MIN) delete ja.pliki[k]
  if (!zapisany && !koniec && Object.keys(ja.pliki).length === 0) return // sesja bez zmian nie zostawia pliku
  try {
    await $.fs.write(`${folder}/${ja.id}.json`, JSON.stringify({ ...ja, at: teraz, koniec, pliki: koniec ? {} : ja.pliki }))
    zapisany = true
  } catch {
    // plik zajęty: zapisze go następna zmiana albo puls
  }
}

async function czytajInne($: EngineInterface, teraz: number): Promise<Rejestr[]> {
  const wynik: Rejestr[] = []
  let wpisy: { name: string }[] = []
  try {
    wpisy = await $.fs.list(folder)
  } catch {
    return wynik // brak folderu = nikt jeszcze nic nie zmienił
  }
  for (const w of wpisy) {
    if (!w.name.endsWith('.json') || w.name === `${ja.id}.json`) continue
    try {
      const v: unknown = JSON.parse(String(await $.fs.read(`${folder}/${w.name}`)))
      if (zywy(v, teraz, ustawienia.zyjeMin)) wynik.push(v)
    } catch {
      // w trakcie zapisu albo zniknął: pomijamy tym razem
    }
  }
  return wynik
}

function kluczZ($cwd: string, input: unknown, tool: string): { surowa: string; klucz: string } | null {
  const pole = PLIKOWE.get(tool)
  if (!pole) return null
  const surowa = (input as Record<string, unknown> | null)?.[pole]
  if (typeof surowa !== 'string' || !surowa) return null
  const klucz = normujSciezke(surowa, $cwd)
  if (!klucz || ustawienia.pomin.some(s => klucz.toLowerCase().includes(s))) return null
  return { surowa, klucz }
}

async function stanTekst($: EngineInterface): Promise<string> {
  const teraz = await $.clock.now()
  const inne = await czytajInne($, teraz)
  const linie = [`Strażnik kolizji jest ${ustawienia.wlaczony ? 'włączony' : 'wyłączony'}. Pyta przed zmianą pliku, który inna otwarta sesja zmieniła w ostatnich ${ustawienia.oknoMin} min.`]
  const zajete = inne
    .map(o => ({ o, n: Object.values(o.pliki).filter(f => teraz - f.at <= ustawienia.oknoMin * MIN).length }))
    .filter(x => x.n > 0)
  linie.push(zajete.length
    ? `Inne otwarte sesje ze świeżymi zmianami: ${zajete.map(x => `„${przytnij(nazwaSesji(x.o), 40)}” (${x.n} plik.)`).join(', ')}.`
    : 'Żadna inna otwarta sesja nie zmieniła pliku w tym czasie.')
  const moje = Object.values(ja.pliki).filter(f => teraz - f.at <= ustawienia.oknoMin * MIN)
  linie.push(moje.length ? `Ta sesja zmieniła ${moje.length} plik.: ${moje.slice(-5).map(f => nazwaPliku(f.sciezka)).join(', ')}.` : 'Ta sesja nie zmieniła pliku w tym czasie.')
  linie.push(`Ustawienia: /${KOMENDA} on|off, /${KOMENDA} okno <minuty>.`)
  return linie.join('\n')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await przygotuj($)
      await $.command.register({ name: KOMENDA, description: 'Strażnik kolizji: stan i ustawienia (on|off, okno <minuty>)', argumentHint: '[on|off|okno <minuty>]' })
    } catch {
      // zajęta nazwa komendy albo brak folderu domowego: strażnik i tak działa przy zmianach
    }
    // puls rejestru: inne sesje uznają rejestr bez zmian przez 15 min za zamknięty
    $.clock.every(60_000, () => zapiszSwoj($))
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (zapisany) await zapiszSwoj($, true).catch(() => undefined)
    return next(e)
  })

  // Nazwa tej sesji w pytaniach innych sesji: tytuł sesji od silnika (ten z listy sesji; zmiana nazwy też się liczy),
  // a gdy go brak - pierwsze zwykłe polecenie (bez komend „/…” i bez nagłówka briefu).
  const zTytulu = (t: unknown) => {
    if (typeof t !== 'string' || !czystyTytul(t)) return
    ja.tytul = przytnij(czystyTytul(t), 80)
    maTytul = true
  }
  on('classic.SessionStart', async ($, e, next) => {
    try {
      zTytulu(e.session_title)
    } catch {
      // bez tytułu: zostaje nazwa z polecenia
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('classic.UserPromptSubmit', async ($, e, next) => {
    try {
      zTytulu(e.session_title)
    } catch {
      // bez tytułu: zostaje nazwa z polecenia
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('prompt.submit', async ($, e, next) => {
    if (!maTytul && !ja.tytul && e.origin && ['composer', 'bridge', 'sdk'].includes(e.origin.kind) && e.text) {
      const t = tytulZPolecenia(e.text)
      if (t) ja.tytul = przytnij(t, 80)
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('tool.check', async ($, e, next) => {
    const core = await next(e)
    if (core.decision === 'deny' || !ustawienia.wlaczony || !PLIKOWE.has(e.tool)) return core
    if (e.approver === undefined) return core // nikogo do zapytania (claude -p): nie psujemy pracy bez nadzoru
    if (!(await przygotuj($))) return core
    const k = kluczZ(ja.cwd, e.input, e.tool)
    if (!k) return core
    const teraz = await $.clock.now()
    const traf = kolizja(k.klucz, await czytajInne($, teraz), teraz, ustawienia.oknoMin, zatwierdzone)
    if (!traf) return core
    czeka.set(k.klucz, traf)
    return {
      decision: 'ask',
      reason: `Strażnik kolizji: inna otwarta sesja („${przytnij(nazwaSesji(traf.inna), 60)}”) zmieniła ${nazwaPliku(k.surowa)} ${temu(teraz - traf.at)}. Zatwierdź, jeśli obie zmiany mają trafić do tego pliku; inaczej odmów - Claude zapyta, co dalej.`,
    }
  }).catch(($, e, next) => (next.called ? undefined : next(e))) // błąd sprawdzenia: zmiana przechodzi (strażnik doradczy)

  // Zmiana rusza (po zgodzie albo bez kolizji): zapis w rejestrze przed wykonaniem, żeby równoległa sesja już ją widziała.
  on('tool.call', async ($, e, next) => {
    if (!ustawienia.wlaczony || !PLIKOWE.has(e.tool) || !(await przygotuj($))) return next(e)
    const k = kluczZ(ja.cwd, e, e.tool)
    if (!k) return next(e)
    const traf = czeka.get(k.klucz)
    if (traf) {
      zatwierdzone.set(`${k.klucz}|${traf.inna.id}`, traf.at)
      czeka.delete(k.klucz)
    }
    ja.pliki[k.klucz] = { sciezka: k.surowa, at: await $.clock.now() }
    await zapiszSwoj($)
    return next(e)
  }).catch(($, e, next) => (next.called ? undefined : next(e)))

  on('command.run', { command: KOMENDA }, async ($, e) => {
    await przygotuj($)
    const [a, b] = String(e.args || '').trim().split(/\s+/)
    const k = (a || '').toLowerCase()
    if (k === 'on' || k === 'off') {
      ustawienia.wlaczony = k === 'on'
      await $.store.set('ustawienia', ustawienia)
      return { text: `Strażnik kolizji ${ustawienia.wlaczony ? 'włączony' : 'wyłączony'} (ta sesja i nowe).` }
    }
    if (k === 'okno' && Number(b) > 0) {
      ustawienia.oknoMin = Math.round(Number(b))
      await $.store.set('ustawienia', ustawienia)
      return { text: `Strażnik kolizji liczy teraz zmiany innych sesji z ostatnich ${ustawienia.oknoMin} min.` }
    }
    return { text: await stanTekst($) }
  }).catch(() => ({ text: 'Strażnik kolizji: nie udało się odczytać stanu.' }))
}
