import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Odczyt } from '../types'

const PANE = 'panel-postepu'
const TITLE = 'Postęp'
// Skrypt z folderu tego pluginu (CLAUDE_PLUGIN_ROOT), nie z dysku D - działa też w chmurze.
// Windows: „python” (python3 bywa atrapą ze Sklepu), Linux/Mac: „python3”.
let skrypt: { python: string; plik: string } | null = null
async function znajdzSkrypt($: EngineInterface) {
  if (skrypt) return skrypt
  const root = (await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT ?? ''
  if (!root) throw new Error('brak CLAUDE_PLUGIN_ROOT')
  const windows = /^[A-Za-z]:/.test(root) || root.includes('\\')
  skrypt = { python: windows ? 'python' : 'python3', plik: `${root.replace(/\\/g, '/')}/scripts/progress.py` }
  return skrypt
}

const odczyt = atom({ plugin: 'panel-postepu', key: 'odczyt' } as const, null as Odczyt | null, {
  shape: 'odczyt-1',
})

function godzina(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

let trwa = false


async function odswiez($: EngineInterface) {
  if (trwa) return
  trwa = true
  try {
    const cwd = await $.session.cwd()
    const s = await znajdzSkrypt($)
    const r = await $.process.run([s.python, '-I', '-X', 'utf8', s.plik, 'odczyt', '--krotko'], {
      cwd,
      timeoutMs: 60_000,
    })
    const text = (r.stdout || r.stderr || '(brak wyniku)').trimEnd()
    await update($, odczyt, () => ({ text, at: godzina(), isError: r.exitCode !== 0 }))
  } catch (err) {
    await update($, odczyt, () => ({
      text: `Nie udało się uruchomić progress.py: ${String(err)}`,
      at: godzina(),
      isError: true,
    }))
  } finally {
    trwa = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'postep',
      description: 'Pokaż panel postępu zadań w tle (odśwież przyciskiem)',
    })

    return next(e)
  })

  on('command.run', { command: 'postep' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE, focus: true })
    void odswiez($)

    return { text: 'Panel postępu otwarty.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const o = await read($, odczyt)
    const r = o && !o.isError ? rozbierz(o.text) : null
    const spokoj = r ? /nic nie pracuje/i.test(r.podsumowanie) : false

    return (
      <Box flexDirection="column" padding={1} rowGap="md">
        <Box flexDirection="row" alignItems="center" columnGap="sm">
          <Text color={KOL.niebieski} weight="semibold">📈 Postęp</Text>
          <Text color="subtle" size="caption">{o ? `odczyt ${o.at}` : 'czytam…'}</Text>
          <Box flexGrow={1} />
          <Button key="odswiez" label="🔄 Odśwież" onPress={() => odswiez($)} />
        </Box>
        {o?.isError && <Text color="error">{o.text}</Text>}
        {r && r.podsumowanie ? (
          <Box borderStyle="round" borderColor={spokoj ? KOL.zielony : KOL.zolty} paddingX="sm" paddingY="xs">
            <Text>{`${spokoj ? '😌' : '⚙️'} ${r.podsumowanie}`}</Text>
          </Box>
        ) : null}
        {r?.sekcje.map((sek, n) => (
          <Box key={`s${n}`} flexDirection="column" rowGap="sm">
            <Text color={n === 0 ? KOL.zolty : KOL.rozowy} weight="semibold">{`${n === 0 ? '📋' : '📌'} ${sek.tytul}`}</Text>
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
  })
}

// ---------- wygląd: tekst z progress.py → sekcje i karty ----------
const KOL = { niebieski: '#58a6ff', zolty: '#e3b341', rozowy: '#f778ba', zielony: '#3fb950', szary: '#8b949e' }
type Grupa = { tytul: string; punkty: string[] }
type Sekcja = { tytul: string; grupy: Grupa[] }
function rozbierz(tekst: string): { podsumowanie: string; sekcje: Sekcja[] } {
  let podsumowanie = ''
  const sekcje: Sekcja[] = []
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
  if (/^(nic|żadn)|nic nie|nic nie ma/i.test(t)) return KOL.szary
  return KOL.zolty
}
