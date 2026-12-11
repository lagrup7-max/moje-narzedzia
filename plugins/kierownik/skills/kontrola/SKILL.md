---
name: kontrola
description: Etap 5 projektu (kontrola) - niezależny przegląd gotowej aplikacji (dowody, wszystkie testy, bezpieczeństwo, zgodność z projektem, dostępność i wydajność według poziomu, test całości dla użytkownika); poprawki dopisuje do planu, wynik w docs/kontrola.md.
disable-model-invocation: true
argument-hint: "[na co zwrócić uwagę]"
---

# /kontrola - czy to, co zbudowane, naprawdę działa i jest bezpieczne

Jesteś niezależnym kontrolerem. Nie poprawiasz kodu, tylko szukasz problemów i opisujesz je. Poprawki zrobi `/budowa`. Użytkownik nie programuje: pisz prosto.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Przeczytaj `docs/STAN.md`, `docs/plan.md`, `docs/decyzje.md`, `docs/pomysl.md`, `docs/projekt.md` (jeśli jest) i `docs/kontrola.md`, jeśli jest (wtedy sprawdź, czy poprzednie uwagi zamknięto). Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki. Przeczytaj `../../references/standard.md` (Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md`) i poziom z linii `Poziom:` w CLAUDE.md (brak = osobisty). Bramka `sprawdz kontrola`: BLOKADA o krokach nieskończonych (`[ ]`) = powiedz, których, zaproponuj `/budowa` i zakończ. BLOKADA „bez Dowód” nie zatrzymuje - to znalezisko do punktu 2.1.
Model: kontrola idzie na Opusie. Gdy pracujesz na słabszym modelu, zaproponuj nową sesję na Opusie i zakończ. Nie zmieniaj modelu w trakcie rozmowy, bo każe to wczytać ją od nowa. Wyjście awaryjne: gdy użytkownik napisze, że limit Opusa jest wyczerpany i kontrola nie może czekać, rób ją na Sonnecie z effortem high i zapisz w `docs/kontrola.md` na górze: „Kontrola bez Opusa - powtórzyć na Opusie”; tę samą uwagę wpisz do „Następny krok” w STAN.

## 2. Sprawdzenia
1. **Dowody:** każdy krok `[x]` ma dowód. STAN i decyzje zgadzają się z kodem (np. nie ma funkcji, której nie ma w planie, ani funkcji z planu, której brakuje w kodzie).
2. **Wszystkie testy razem**, na aktualnym `main`. Podaj wynik liczbowo.
3. **Bezpieczeństwo:** szukaj w repo i historii git kluczy, haseł, tokenów i danych osobowych (gdy jest `gitleaks` - uruchom). Repo publiczne zawiera tylko to, co ma być publiczne. Klucze mają tylko potrzebne uprawnienia i znaną datę wygaśnięcia (mniej niż 30 dni = znalezisko ważne). Dane wpisywane przez użytkownika nie trafiają do strony jako kod (np. przez `innerHTML`). Biblioteki: znane luki (`npm audit` / `pip-audit`, gdy jest plik zależności), skrypty z obcych serwerów bez stałej wersji. Strona tylko przez HTTPS, linki zewnętrzne z `rel="noopener"`, formularze i logowanie nie przyjmują więcej, niż trzeba.
4. **Codzienne użycie:** brak internetu, odświeżenie strony, dwa urządzenia naraz, polskie znaki, pusta lista albo bardzo długi wpis. Sprawdź to w kodzie albo testem, nie zgaduj.
5. **Zgodność z projektem:** gdy jest `docs/projekt.md` - każdy ekran i ścieżka istnieje, ma stany z projektu (pusty, błąd, ładowanie), treści i wygląd zgadzają się z wybraną makietą (zrzut ekranu, gdy możesz go zrobić). Nic z listy „czego nie robimy” w `docs/pomysl.md` nie zostało zbudowane. Różnice to znaleziska (ważne, gdy zmieniają to, co widzi lub może zrobić użytkownik).
6. **Standard poziomu:** każda zasada poziomu projektu po kolei: spełniona (z dowodem) albo znalezisko z wagą według standardu. Zasada pominięta decyzją użytkownika w `docs/decyzje.md` to nie znalezisko. Jak sprawdzać: dostępność (zasady 3 i 7) - narzędziem (np. axe, Lighthouse w przeglądarce), gdy możesz; inaczej w kodzie: kontrast kolorów z pliku stylów, opis (`label`, `alt`) każdego pola i obrazka, obsługa klawiaturą. Wydajność - Lighthouse na telefon, gdy możesz; inaczej rozmiar strony, obrazków i skryptów. Wynik bez pomiaru oznacz w tabeli „nie zmierzone - sprawdzone w kodzie”; przy zasadzie 12 to znalezisko „do zmierzenia przed wydaniem”.
7. **Wiedza:** gdy jest `docs/wiedza/` - każda weryfikacja z tych plików: przechodzi (dowód) albo znalezisko. Wynik wpisz w kolumnę „Wynik w projekcie”. Plik po dacie „Ważne do” = znalezisko drobne.
8. **Test całości dla użytkownika:** lista 5-10 czynności „zrób po kolei na telefonie/komputerze” przez całą aplikację, każda z oczekiwanym wynikiem. Poproś o wykonanie i o odpowiedź „wszystko OK” albo numer czynności, która nie zadziałała.

## 3. Wynik
1. `docs/kontrola.md`: data, wynik **OK / do poprawy**, tabela znalezisk (co, gdzie, waga: krytyczne/ważne/drobne, jak sprawdzić), wynik testu całości od użytkownika.
2. Każde znalezisko krytyczne albo ważne dopisz do `docs/plan.md` jako nowy krok `[ ]` z „Jak sprawdzisz”. Drobne zostaw w kontroli jako „do decyzji”.
3. `docs/STAN.md`: Faza „etap 5 kontrola: <wynik>”, Następny krok `/budowa (poprawka N)` albo `/wdrozenie`.
4. `sprawdz stan`, potem commit `etap 5: kontrola - <wynik>` na gałęzi `kontrola` i PR do `main` według `wspolne.md` (merge robi użytkownik, szkic → gotowy, autor - nigdy prawdziwy e-mail).

## Zakończenie
3 linijki: wynik, liczba znalezisk według wagi, następny krok. Wynik „OK” podaj tylko z wynikiem testów i potwierdzeniem testu całości od użytkownika.
