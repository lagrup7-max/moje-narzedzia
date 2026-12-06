import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Odczyt } from '../types'

const PANE = 'panel-postepu'
const TITLE = 'Postęp'
// Panel działa tylko lokalnie (Windows); skrypt czytany z lokalnej kopii jednego źródła narzędzi.
const SKRYPT = 'D:/Claude/moje-narzedzia/plugins/panel-postepu/scripts/progress.py'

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
    const r = await $.process.run(['python', '-I', '-X', 'utf8', SKRYPT, 'odczyt', '--krotko'], {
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
    void $.ui.open({ id: PANE, title: TITLE })
    void odswiez($)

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

    return (
      <Box flexDirection="column">
        <Box>
          <Text dimColor>{o ? `Odczyt z ${o.at} ` : 'Czytam postęp… '}</Text>
          <Button key="odswiez" label="Odśwież" onPress={() => odswiez($)} />
        </Box>
        {o && (
          <Text color={o.isError ? 'red' : undefined} wrap="wrap">
            {o.text}
          </Text>
        )}
      </Box>
    )
  })
}
