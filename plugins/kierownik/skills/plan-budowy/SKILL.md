---
name: plan-budowy
description: Etap 3 projektu (plan) - z docs/pomysl.md układa plan budowy w krokach pionowych (każdy do kliknięcia i sprawdzenia przez użytkownika), po akceptacji zapisuje docs/plan.md i STAN.
disable-model-invocation: true
argument-hint: "[uwagi do planu]"
---

# /plan-budowy - od decyzji „budujemy” do listy kroków

Użytkownik nie programuje i decyduje. Ty planujesz, rekomendujesz i tłumaczysz prostym językiem.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Bramka: `sprawdz plan`; BLOKADA (brak `docs/pomysl.md` albo werdykt inny niż „budować”) = zaproponuj `/pomysl` i zakończ. UWAGA „brak docs/projekt.md” = zaproponuj najpierw `/projekt` (makiety oszczędzają przeróbek w budowie); gdy użytkownik woli pominąć, planuj dalej.
Przeczytaj `docs/pomysl.md`, `docs/decyzje.md`, `docs/STAN.md`, `docs/projekt.md` (jeśli jest) oraz `docs/plan.md`, jeśli już jest (wtedy popraw go zamiast pisać od nowa). Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki (zasady techniczne stacku). Przeczytaj `../../references/standard.md` (Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md`) i stosuj poziom z linii `Poziom:` w CLAUDE.md (brak = osobisty).
**Wiedza** (poziom firmowy i publiczny): zanim ułożysz kroki, wywołaj skill `kierownik:wiedza` z argumentem `plan`. Jego kroki i weryfikacje wpisz do kroków planu, a `docs/wiedza/` zapisz razem z planem (§4).

## 2. Kroki pionowe
- Podziel najmniejszą wersję na **kroki pionowe**. Każdy krok daje coś widocznego, co da się kliknąć, np. „można się zalogować”. Nie dziel na warstwy techniczne, np. „baza danych”. Zwykle wychodzi 4-10 kroków.
- **Krok 1 = szkielet:** pusta aplikacja w wybranym stacku, która się uruchamia i jest wdrożona pod publicznym adresem. Wdrażasz od pierwszego dnia, żeby na końcu nie było niespodzianek.
- Gdy jest `docs/projekt.md`: kroki idą za ścieżkami użytkownika, szkielet wnosi system wyglądu (`makiety/wyglad.css`), a „Jak sprawdzisz” porównuje ekran z wybraną makietą. Treści „co dostarczasz Ty” wpisz jako „[ty]” do kroków, które ich potrzebują.
- Każdy krok ma: cel (1 zdanie), **Jak sprawdzisz** (czynność dla nie-programisty, np. „otwórz adres, wpisz X, widzisz Y”), rozmiar (mały/średni/duży) i klasę pracy: Opus (domyślnie; zawsze przy danych, logowaniu, bezpieczeństwie, architekturze, płatnościach) albo Sonnet (typowy krok, gdy wynik będzie równie dobry). W razie wątpliwości Opus. Haiku nie pisze kodu.
- Wymagania poziomu, których nie załatwi sam kod (kopie danych, monitoring, polityka prywatności, testy całych ścieżek), wpisz jako kroki albo części kroków - według sekcji „Jak stosować” w standardzie.
- **Co musisz przygotować:** zbierz wszystko, czego Claude nie zrobi sam - konta i usługi do założenia, klucze, płatności, treści z `docs/projekt.md` (teksty, zdjęcia, logo), decyzje. Przy każdej pozycji: co dokładnie, ile kosztuje (gdy płatne) i „potrzebne przed krokiem N”.
- Ryzyka i pytania otwarte wpisz tylko wtedy, gdy zmieniają kolejność kroków albo wybór stacku. Niepewne ryzyko sprawdź testem we wczesnym kroku, zamiast od razu zakładać nowe konta, organizacje czy usługi.
- Dane, które aplikacja zapisuje na żywo (np. plik listy), trzymaj poza plikami zmienianymi przez PR-y kroków (osobne repo albo gałąź) - inaczej scalanie PR nadpisuje zmiany z telefonu.
- Sprawdź, czego sesja w chmurze nie zrobi: zakładanie repo publicznych, włączanie GitHub Pages i innych ustawień repo, otwieranie adresu wdrożonej strony (sieć bywa zablokowana). Każdą taką czynność wpisz do kroku jako „[ty]” z dokładnym kliknięciem albo poleceniem do wklejenia na laptopie. Dla pustego repo dopisz „[ty] gałąź `main` z pierwszym commitem”, bo bez niej nie ma PR.

## 3. Przegląd i akceptacja
1. Gdy pracujesz na modelu słabszym niż Opus i masz subagenta, daj plan do przeglądu subagentowi na Opus (`model: opus`). Przegląd jest częścią tej komendy: wywołanie `/plan-budowy` to zgoda na niego, nie pytaj o nią osobno (także przy regułach typu „subagent = zadanie L”). Ma sprawdzić: czy każdy krok jest pionowy i sprawdzalny, czy czegoś nie brakuje do najmniejszej wersji oraz ryzyka techniczne (logowanie, dostęp, równoczesny zapis, cache, polskie znaki, telefon). Uwzględnij uwagi. Bez subagenta pomiń ten punkt.
2. Pokaż plan jako numerowaną listę, jeden wiersz na krok: cel + jak sprawdzisz + klasa (Opus/Sonnet). Pod nią listę „Co musisz przygotować” i zgody spoza „Stałych zgód” (`wspolne.md` §5) potrzebne w całej budowie. Zapytaj o akceptację planu i te zgody jednym pytaniem. Niczego nie zapisuj przed „tak”. Po „tak”, gdy podglądy kroków mają stałe adresy, a sieć środowiska je blokuje, dodaj adresy wszystkich kroków jedną zmianą środowiska.

## 4. Zapis (po akceptacji)
1. `docs/plan.md`: dla każdego kroku `- [ ] N. <cel>` i pod spodem wcięte „Jak sprawdzisz:”, rozmiar i klasa. Potem sekcja „Co musisz przygotować” (zwykłe punkty `- <co> - przed krokiem N`, bez `[ ]`: kratki oznaczają kroki budowy dla bramki), na końcu „Ryzyka”, jeśli są.
2. `docs/decyzje.md`: `RRRR-MM-DD - plan zaakceptowany (N kroków) - <najważniejszy wybór>`.
3. `docs/STAN.md`: Faza „etap 3 plan - zamknięty”, Następny krok „/budowa (krok 1: szkielet) - <klasa kroku, np. Opus>” (model, na którym otworzyć sesję), Ostatnia zmiana. Do 60 linii.
4. `sprawdz stan`, potem commit `etap 3: plan - N kroków` i PR do `main` (tytuł „Plan budowy - N kroków”; gdy jest już PR tej gałęzi, np. z pomysłem, wystarczy on) według `wspolne.md` (przekaz, gałąź robocza, szkic → gotowy, autor - nigdy prawdziwy e-mail).

## Zakończenie
3 linijki: liczba kroków, co powstanie w kroku 1 (z czynnościami „[ty]”), następny krok (`/budowa`). Dopisz: „Przed `/budowa` scal PR planu (link) - budowa startuje tylko z planu na `main`.”
