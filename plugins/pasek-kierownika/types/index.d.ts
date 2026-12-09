// Zużycie limitu 5h przez tę sesję: od = startedAt sesji, start = % okna przy pierwszym odczycie,
// zebrane = suma z poprzednich okien (gdy 5h zresetuje się w trakcie sesji), ostatni = ostatni odczyt.
export type H5Sesja = { od: number; start: number; reset: number; zebrane: number; ostatni: number }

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
  tokCache?: number
  tokIn?: number
  tokOut?: number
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

// Subagenci przy przycisku Progress: aktywne = w pracy (pending/running/waiting), czekaja = id tych, które czekają na zgodę człowieka.
export type Agenci = { aktywne: number; czekaja: string[] }

// Progress rdzeń (0.3.20): karty subagentów, „paragony” tur głównej sesji, decyzje o uprawnieniach. Listy przycięte do 30.
export type AgentKarta = { id: string; opis: string; typ: string; stan: 'działa' | 'czeka' | 'gotowy' | 'błąd'; narzedzie: string; od: number; koniec: number | null }
export type Paragon = { turnId: string; tekst: string; od: number; ms: number; narzedzia: number; edycje: number; bledy: number; agenci: number; powod: string }
export type Zgoda = { czas: number; narzedzie: string; polecenie: string; decyzja: 'allow' | 'ask' | 'deny'; zrodlo: string; agent: boolean }

declare module 'claude-code' {
  interface PluginState {
    'pasek-kierownika': {
      liczniki: Liczniki | null
      h5sesja: H5Sesja | null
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
      rozwin: { postep: boolean; historia: boolean; zgody: boolean; etap: boolean }
      agenci: Agenci
      karty: AgentKarta[]
      paragony: Paragon[]
      tura: Paragon | null
      zgody: Zgoda[]
    }
  }
}
