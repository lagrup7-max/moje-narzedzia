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
  tokOdczyt?: number
  ost?: { odc: number; zap: number; in: number; out: number } | null
  tokZapis?: number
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

// Dodatki (0.3.36, decyzje 9-11 z rozdz. 12): zmienione pliki tej sesji (najnowsze pierwsze) i puls innych sesji z paskiem (w store, wspólnym dla sesji konta).
export type Plik = { sciezka: string; ile: number; czas: number }
export type Puls = { sesja: string; projekt: string; ostatni: number; prompty: number }
export type Rozwin = { postep: boolean; historia: boolean; zgody: boolean; etap: boolean; kontekst: boolean; pliki: boolean; czaty: boolean }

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
      rozwin: Rozwin
      agenci: Agenci
      karty: AgentKarta[]
      paragony: Paragon[]
      tura: Paragon | null
      zgody: Zgoda[]
      pliki: Plik[]
    }
  }
}
