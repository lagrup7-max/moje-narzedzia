// Strażnik jakości (plugin jakosc): agent nie osłabia kontroli, żeby ją „zaliczyć”.
// tool.check: Bash/PowerShell z git --no-verify, commit -n albo core.hooksPath → deny (zawsze, bez wyjątków);
// Write/Edit/MultiEdit/NotebookEdit istniejącego pliku ustawień kontroli (linter, tsconfig, testy, .husky, CI) → ask.
// Nowy plik ustawień wolno utworzyć. Ask rozstrzyga człowiek; bez człowieka (zadanie w tle) wywołanie odpada.
// Praca seryjna (uruchom.ps1, --safe-mode) nie ładuje hooków - tam pilnuje sam skrypt (-Chronione).
// Błąd samego sprawdzenia przepuszcza werdykt silnika (to strażnik jakości, nie bezpieczeństwa).
import type { EngineInterface, Register } from 'claude-code'
import { bezwzgledna, chroniony, obejscieHookow } from './zasady.ts'

const PLIKOWE = new Map([['Write', 'file_path'], ['Edit', 'file_path'], ['MultiEdit', 'file_path'], ['NotebookEdit', 'notebook_path']])
const POWLOKI = new Set(['Bash', 'PowerShell'])
const NIKT = ' W tej sesji nikt nie może tego zatwierdzić, więc wywołanie jest odrzucone: popraw kod zamiast ustawień kontroli albo zapisz w STAN jako „czeka na ciebie”.'

async function powodPliku($: EngineInterface, tool: string, input: unknown): Promise<string | undefined> {
  const surowa = (input as Record<string, unknown> | null)?.[PLIKOWE.get(tool)!]
  if (typeof surowa !== 'string' || !surowa || !chroniony(surowa)) return undefined
  const sciezka = bezwzgledna(surowa, await $.session.cwd())
  const istnieje = await $.fs.stat(sciezka).then(() => true, () => false)
  if (!istnieje) return undefined
  return `zmiana ustawień kontroli (${surowa}). Agenci często osłabiają je, żeby test lub linter przeszedł. Zatwierdź, tylko jeśli zmiana jest celowa; zwykle trzeba poprawić kod.`
}

export const register: Register = on => {
  on('tool.check', async ($, e, next) => {
    const core = await next(e)
    if (core.decision === 'deny') return core
    if (POWLOKI.has(e.tool)) {
      const polecenie = (e.input as Record<string, unknown> | null)?.command
      const powod = typeof polecenie === 'string' ? obejscieHookow(polecenie) : undefined
      if (powod) return { decision: 'deny', reason: `Jakość: ${powod}. Napraw przyczynę, przez którą hook nie przechodzi, zamiast go omijać.` }
      return core
    }
    if (!PLIKOWE.has(e.tool)) return core
    const powod = await powodPliku($, e.tool, e.input)
    if (!powod) return core
    return { decision: 'ask', reason: `Jakość: ${powod}${e.approver === undefined ? NIKT : ''}` }
  }).catch(($, e, next) => (next.called ? undefined : next(e)))
}
