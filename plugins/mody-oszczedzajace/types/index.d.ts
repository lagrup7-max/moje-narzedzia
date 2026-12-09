export type Poprawka = { tekst: string; at: number } | null

declare module 'claude-code' {
  interface PluginState {
    'mody-oszczedzajace': {
      poprawka: Poprawka // Reflect: ostatnie polecenie wyglądające na poprawkę, czeka na decyzję
    }
  }
}
