// Strażnik D: zapis poza dyskiem D tylko za zgodą człowieka (projekt 007srodowisko-d, B1).
// tool.check: Write/Edit/NotebookEdit z plikiem poza D:\ i poza ~/.claude, ~/.codex, ~/.agents → ask;
// Bash/PowerShell: rekursywne usuwanie junctiona (albo folderu, w którym jest znany junction) → ask.
// Od Claude Code 2.1.304 ask hooka rozstrzyga tylko człowiek (ani klasyfikator trybu auto, ani reguła allow).
// Działa tylko na Windows (w chmurze i na Linuksie przepuszcza wszystko).
// Znane luki (polecenia powłoki nie są parsowane w pełni): zapis z PowerShell/Bash na C (Set-Content, >, Copy-Item),
// Invoke-Expression, powershell -c "...", skrypty .ps1, $(...), eval, bash -c, xargs rm, find -delete.
// Twardą granicę dają reguły uprawnień (autoMode.soft_deny).
// kontrola-repo: dysk D celowo - D:\ to tu dane (dozwolony dysk), nie odczyt z dysku.
import type { EngineInterface, Register } from 'claude-code'
import { bezWieloznacznych, dozwolona, korzenie, normalizuj, podSciezka, usuniecia, znaneJunctiony } from './zasady.ts'

const PLIKOWE = new Map([['Write', 'file_path'], ['Edit', 'file_path'], ['NotebookEdit', 'notebook_path']])
const POWLOKI = new Set(['Bash', 'PowerShell'])
const MAKS_POZIOMOW = 12
const NIKT = ' W tej sesji nikt nie może tego zatwierdzić, więc wywołanie jest odrzucone: zapisz na D albo odłóż krok w STAN jako „czeka na ciebie”.'

type Srodowisko = { windows: boolean; dom: string; cwd: string }

// Windows poznajemy po zmiennej OS (Windows_NT na każdym Windows; w chmurze, na Linuksie i w WSL jej nie ma).
async function srodowisko($: EngineInterface): Promise<Srodowisko> {
  const windows = (await $.env.get('OS')) === 'Windows_NT'
  if (!windows) return { windows, dom: '', cwd: '' }
  return { windows, dom: (await $.env.get('USERPROFILE')) ?? '', cwd: await $.session.cwd() }
}

// realPath ścieżki albo jej najbliższego istniejącego folderu (nowy plik w nowym folderze) + reszta nazwy.
// Gdy silnik nie poda realPath (odczyt niedozwolony, błąd inny niż brak pliku) - zostaje ścieżka z zapisu.
async function gdzieTrafi($: EngineInterface, p: string): Promise<string> {
  const seg = p.split('\\')
  for (let i = seg.length; i >= 1 && seg.length - i <= MAKS_POZIOMOW; i--) {
    const czesc = i === 1 ? `${seg[0]}\\` : seg.slice(0, i).join('\\')
    let real: string | undefined
    try {
      real = (await $.fs.stat(czesc, { resolve: true })).realPath
      if (!real) return p
    } catch (blad) {
      if (/ENOENT/.test(String(blad))) continue
      return p
    }
    const calosc = i < seg.length ? `${real.replace(/[\\/]+$/, '')}\\${seg.slice(i).join('\\')}` : real
    return normalizuj(calosc, '', '') ?? p
  }
  return p
}

async function powodPliku($: EngineInterface, tool: string, input: unknown): Promise<string | undefined> {
  const pole = PLIKOWE.get(tool)!
  const surowa = (input as Record<string, unknown> | null)?.[pole]
  if (typeof surowa !== 'string' || !surowa) return undefined
  const s = await srodowisko($)
  if (!s.windows) return undefined
  const p = normalizuj(surowa, s.dom, s.cwd)
  if (!p) return `nie da się ustalić, gdzie trafi zapis (${surowa}) - decydujesz Ty.`
  const real = await gdzieTrafi($, p)
  if (dozwolona(real, korzenie(s.dom))) return undefined
  return `zapis poza dyskiem D i folderami narzędzi: ${real}. Zatwierdź, tylko jeśli tak ma być.`
}

async function powodPowloki($: EngineInterface, input: unknown): Promise<string | undefined> {
  const polecenie = (input as Record<string, unknown> | null)?.command
  if (typeof polecenie !== 'string') return undefined
  const cele = usuniecia(polecenie)
  if (cele.length === 0) return undefined
  const s = await srodowisko($)
  if (!s.windows) return undefined
  const znane = znaneJunctiony(s.dom)
  for (const cel of cele) {
    const p = normalizuj(cel, s.dom, s.cwd)
    if (!p) continue
    const baza = bezWieloznacznych(p)
    const junction = znane.find(j => podSciezka(j, baza))
    const link = baza === p && !junction
      ? await $.fs.stat(p).then(st => st.isLink, () => false)
      : false
    if (junction || link) {
      return `rekursywne usuwanie ${junction ? `junctiona ${junction}` : `dowiązania ${p}`} może skasować zawartość celu na D. Sam link usuwa: cmd /c rmdir "<link>".`
    }
  }
  return undefined
}

export const register: Register = on => {
  on('tool.check', async ($, e, next) => {
    const core = await next(e)
    if (core.decision === 'deny') return core
    const plikowe = PLIKOWE.has(e.tool)
    if (!plikowe && !POWLOKI.has(e.tool)) return core
    const powod = plikowe ? await powodPliku($, e.tool, e.input) : await powodPowloki($, e.input)
    if (!powod) return core
    return { decision: 'ask', reason: `Strażnik D: ${powod}${e.approver === undefined ? NIKT : ''}` }
  }).catch(($, e, next) =>
    // błąd samego sprawdzenia: przy zapisie i powłoce decyduje człowiek, reszta bez zmian
    PLIKOWE.has(e.tool) || POWLOKI.has(e.tool)
      ? { decision: 'ask', reason: 'Strażnik D nie mógł sprawdzić tego wywołania, więc decydujesz Ty.' }
      : next.called ? undefined : next(e),
  )
}
