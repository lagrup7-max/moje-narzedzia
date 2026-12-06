export type Liczniki = {
  ctxPct: number | null
  ctxTok: number | null
  ctxOkno: number
  h5Pct: number | null
  h5Reset: string | null
  tydzPct: number | null
  tydzReset: string | null
  koszt: number | null
  start: number
  cacheWygasa: number | null
  cacheTtl: number
}

export type Naglowek = {
  projekt: string
  galaz: string | null
  model: string
  polecen: number
  ostatnia: number | null
  trafienia: number | null
}

export type Etap = {
  faza: string
  nastepny: string
  decyzje: string[]
  plik: string
  cel?: string
  statusy?: { element: string; status: string }[]
}

export type Odczyt = { text: string; at: string; isError: boolean }

export type Stan = { kind: 'pusto' | 'pisze' | 'gotowe' | 'blad'; tekst: string }

export type Wpis = { czas: number; projekt: string; tekst: string; dokladnie: boolean }

declare module 'claude-code' {
  interface PluginState {
    'pasek-kierownika': {
      liczniki: Liczniki | null
      naglowek: Naglowek | null
      tik: number
      polecenie: string
      akcje: string[]
      odpowiedz: string
      wyjasnienie: Stan
      historia: Wpis[]
      ogladany: number
      etap: Etap | null
      postep: Odczyt | null
    }
  }
}
