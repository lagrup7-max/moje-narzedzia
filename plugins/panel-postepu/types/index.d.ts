export type Odczyt = { text: string; at: string; isError: boolean }

declare module 'claude-code' {
  interface PluginState {
    'panel-postepu': { odczyt: Shaped<Odczyt | null> }
  }
}
