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
  git?: boolean // A12: folder jest w repozytorium git (także przy odłączonym HEAD)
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
  kroki?: string[]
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
// B10 (0.3.41): tokeny, koszt, trafienia cache i model tury - opcjonalne, starsze paragony ich nie mają
export type Paragon = { turnId: string; tekst: string; od: number; ms: number; narzedzia: number; edycje: number; bledy: number; agenci: number; powod: string; tok?: { odc: number; zap: number; in: number; out: number }; koszt?: number; trafienia?: number | null; model?: string }
export type Zgoda = { czas: number; narzedzie: string; polecenie: string; decyzja: 'allow' | 'ask' | 'deny'; zrodlo: string; agent: boolean }

// Dodatki (0.3.36, decyzje 9-11 z rozdz. 12): zmienione pliki tej sesji (najnowsze pierwsze) i puls innych sesji z paskiem (w store, wspólnym dla sesji konta).
export type Plik = { sciezka: string; ile: number; czas: number }
export type Puls = { sesja: string; projekt: string; ostatni: number; prompty: number }
// B9: tokeny okresów z progress.py tokeny: okres -> modele [odczyt, zapis, wejście, wyjście], sesje, tury
export type OkresTok = { modele: Record<string, number[]>; sesje: number; tury: number }
export type Tokeny = { at: number; okresy: Record<string, OkresTok> | null; blad: string }
export type Grzanie = { klik: number; do: number | null; podtrzymania: number; cieplyDo: number | null }
export type Rozwin = { postep: boolean; historia: boolean; zgody: boolean; etap: boolean; kontekst: boolean; pliki: boolean; czaty: boolean }

export type StanSesji = 'busy' | 'waiting' | 'idle'

declare module 'claude-code' {
  interface PluginState {
    // A12: odczyt potwierdzenia z time-machine (licznik otwarć panelu sygnałem paska); pisze tylko time-machine
    'time-machine': {
      otwarciaSygnalem: number
    }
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
      // 0.4.0 światło: zapisane = przekaz i STAN po ostatniej wiadomości + git bez zmian
      zapisane: boolean
      turaTrwa: boolean
      stanSesji: StanSesji
      tlo: string[] // typy zadań w tle z Stop (bez subagentów)
      potwierdzWyczysc: boolean
      tokeny: Tokeny | null
      grzanie: Grzanie
      kosztApi: { od: number; suma: number } | null
      sygnalTM: number
    }
  }
}
