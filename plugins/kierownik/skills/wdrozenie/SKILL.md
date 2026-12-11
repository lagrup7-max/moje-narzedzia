---
name: wdrozenie
description: Etap 6 projektu (wydanie) - wydaje sprawdzoną wersję do używania (znacznik wersji, adres na żywo z dowodem, instrukcja dla użytkownika, opis utrzymania, sprzątanie za zgodą).
disable-model-invocation: true
argument-hint: "[podglad] [numer wersji, np. 1.0]"
---

# /wdrozenie - wersja do codziennego używania

Aplikacja zwykle działa w sieci od kroku 1 (szkielet). Tu ją **wydajesz**: oznaczasz wersję, opisujesz używanie i utrzymanie, sprzątasz. Użytkownik nie programuje: pisz prosto.
Argument `podglad`: pokaż tylko, co zrobisz w każdym punkcie, bez zapisu, znacznika, push i usuwania.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Przeczytaj `docs/STAN.md`, `docs/kontrola.md`, `docs/plan.md`, `docs/pomysl.md`. Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki. Bramka `sprawdz wdrozenie`: BLOKADA o krokach planu = zaproponuj `/budowa`, o kontroli = `/kontrola`; zakończ. Sprawdź też sam, że `docs/kontrola.md` ma wynik testu całości od użytkownika - bez niego zaproponuj `/kontrola` i zakończ.
Bezpieczeństwo: przejdź listę `../../references/bezpieczenstwo-wdrozenia.md` (Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/bezpieczenstwo-wdrozenia.md`) i zapisz tabelę w `docs/UTRZYMANIE.md`; „nie” w punkcie blokującym = nie wydawaj, zaproponuj poprawkę i zakończ.

## 2. Wydanie
1. **Wersja:** numer z argumentu albo `1.0` (kolejne: `1.1` drobne, `2.0` duże zmiany). Numer widoczny w aplikacji (np. stopka) i w `docs/STAN.md`.
2. **Adres na żywo:** otwórz adres i sprawdź, że pokazuje nową wersję. Gdy sesja nie sięga adresu, podaj użytkownikowi jedno polecenie do wklejenia na laptopie albo poproś o zrzut ekranu ze stopką wersji. Bez dowodu nie idź dalej.
3. `docs/INSTRUKCJA.md` (1 ekran, dla użytkownika): adres, do czego służy, jak używać (3-6 czynności), jak dodać ikonę na telefonie (osobno iPhone i Android, po nazwach opcji), co zrobić, gdy coś nie działa.
4. `docs/UTRZYMANIE.md` (1 ekran): koszt miesięczny, gdzie są dane i jak zrobić ich kopię, jak wrócić do poprzedniej wersji (znacznik git), co wygasa (klucze, domeny, okresy próbne) i kiedy - datę ustal albo zapytaj o nią użytkownika; gdy zostało mniej niż 30 dni, oznacz ją jako PILNE na górze pliku i w odpowiedzi końcowej - kto ma dostęp. Przy poziomie firmowym i publicznym (`../../references/standard.md`; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md`) także kopie danych z odtworzeniem, monitoring i plan awaryjny.
5. **Sprzątanie (pokaż listę):** scalone gałęzie, pozycje testowe w danych, otwarte stare PR. Ze stałą zgodą na sprzątanie (`wspolne.md` §5) usuwasz od razu i pokazujesz listę; bez niej - dopiero po „tak”.
6. **Wnioski:** gdy jest `docs/wiedza/`, wywołaj skill `kierownik:wiedza` z argumentem `przeglad` (użytkownik wybiera, co przenieść do frameworku na następne projekty).

## 3. Zapis
1. `docs/STAN.md`: Faza „wydane v<numer> - utrzymanie”, Następny krok „nowe funkcje: `/plan-budowy` z listą życzeń” albo „nic - używaj”, Ostatnia zmiana.
2. `docs/decyzje.md`: `RRRR-MM-DD - wydana wersja <numer>`.
3. `sprawdz stan`, potem commit `etap 6: wydanie v<numer>` na gałęzi `wydanie-v<numer>` i PR do `main` według `wspolne.md` (szkic → gotowy, autor - nigdy prawdziwy e-mail). Po scaleniu przez użytkownika znacznik `v<numer>` i wydanie (GitHub Release) robi sam Action `.github/workflows/wydanie.yml` z szablonu. Sprawdź: `gh release view v<numer>` - jest = podaj link w zakończeniu. Projekt bez tego Action (założony przed 2026-12-09) albo Action czerwony: znacznik `v<numer>` na `main` i push znacznika; gdy sesja nie może, podaj polecenie dla laptopa i zaproponuj skopiowanie `wydanie.yml` z szablonu (`../../../rdzen/szablon/github/workflows/`; Codex: `D:/Claude/moje-narzedzia/plugins/rdzen/szablon/github/workflows/`) do `.github/workflows/`.

## Zakończenie
3 linijki: wydana wersja i adres, gdzie instrukcja, co zostało do decyzji (sprzątanie, wygasające rzeczy z datami).
