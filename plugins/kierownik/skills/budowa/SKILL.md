---
name: budowa
description: Etap 4 projektu (budowa) - wykonuje jeden krok z docs/plan.md (gałąź, test, kod, dowód), oznacza go jako zrobiony, aktualizuje STAN i otwiera PR do sprawdzenia przez użytkownika.
disable-model-invocation: true
argument-hint: "[numer kroku]"
---

# /budowa - jeden krok planu na jedno wywołanie

Użytkownik nie programuje. Robisz jeden krok, pokazujesz dowód i mówisz, jak sprawdzić efekt samemu.

## 1. Kontekst (bez pytań)
Przeczytaj `docs/STAN.md`, `docs/przekaz.md` (jeśli jest) i `docs/plan.md`. Bez planu (ani w folderze, ani na żadnej gałęzi) zaproponuj `/plan-budowy` i zakończ.
**Plan musi być na `main`** (każdy krok to gałąź od `main`, więc bez scalonego planu krok nie widzi `docs/plan.md` ani `docs/pomysl.md`). Sprawdź gałąź główną, nie folder: gdy jest remote, `git fetch origin main` i `git show origin/main:docs/plan.md`; bez remote `git show main:docs/plan.md`. Gdy polecenie się nie udaje (planu nie ma na `main`), znajdź PR planu (`gh pr list --state open`, jeśli działa) i napisz tylko: „Plan nie jest jeszcze scalony. Scal PR planu (link) - kliknij „Merge” na GitHub (gdy PR jest szkicem, najpierw „Ready for review”) - i wpisz `/budowa` ponownie.” Potem zakończ, bez pracy nad krokiem. Krok to numer z argumentu albo pierwszy `[ ]`. Gdy wszystkie mają `[x]`, powiedz, że budowa skończona, i zaproponuj kontrolę i wdrożenie. Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki (zasady techniczne stacku).

## 2. Praca
1. Gałąź `budowa/krok-N` od aktualnego `main` (albo kontynuuj istniejącą). Na `main` nic nie zapisuj. Każdy krok dostaje własny PR, nie dopisuj go do PR pomysłu ani planu. Gdy repo nie ma `main` (puste), zatrzymaj się i poproś użytkownika o zgodę na pierwszy commit na `main`.
2. Zacznij od sprawdzenia: test albo prosty skrypt, który odtwarza „Jak sprawdzisz” z planu. Uruchom go i zobacz, że nie przechodzi.
3. Pisz kod małymi częściami. Po każdej działającej części zrób commit.
4. Przy błędzie postępuj według `jakosc:szukanie-bledu`: najpierw przyczyna, potem jedna zmiana naraz. Zanim powiesz „gotowe”, postępuj według `jakosc:sprawdz-przed-gotowe`: uruchom sprawdzenie i pokaż wynik.
5. Gdy krok okaże się większy niż w planie (np. potrzebuje nowej usługi albo kosztu), zatrzymaj się i zapytaj. Nie rozszerzaj zakresu po cichu.
6. Każdy krok podbija numer wersji widoczny w aplikacji (np. w stopce), żeby użytkownik wiedział, którą wersję widzi. PR-y nie zmieniają plików z danymi, które aplikacja zapisuje na żywo.
7. Instrukcje do cudzych stron (GitHub, ustawienia kont) pisz po nazwach pól i „wpisz X w wyszukiwarkę”, nie po położeniu przycisków - formularze się zmieniają.
8. Klucze, hasła i dane logowania tylko w zmiennych środowiskowych albo w ustawieniach usługi, nigdy w repo. Gdy krok wymaga klucza z terminem ważności, zaproponuj długi termin (np. rok) i wpisz datę wygaśnięcia do `docs/STAN.md` - bez niej aplikacja przestanie działać bez ostrzeżenia. Gdy trzeba założyć konto albo coś kupić, zrobi to użytkownik.

## 3. Koniec kroku
1. `docs/plan.md`: zmień `[ ]` na `[x]` i dopisz „Dowód: <wynik testu / adres podglądu>”. Gdy nie możesz sam otworzyć adresu albo zmienić ustawienia (np. GitHub Pages z chmury), podaj użytkownikowi jedno polecenie do wklejenia na laptopie (np. `curl -s -o NUL -w "%{http_code}" <adres>`) albo dokładne kliknięcia. Jego wynik wpisz jako „Dowód (od użytkownika)”.
2. `docs/STAN.md`: Faza „etap 4 budowa - krok N z M”, Następny krok „/budowa (krok N+1: <cel>)” albo „kontrola” po ostatnim kroku, Ostatnia zmiana.
3. Usuń `docs/przekaz.md`, jeśli był. Commit, push gałęzi, PR do `main`. W opisie PR: co działa, **Jak sprawdzisz**, dowód. Merge robi użytkownik na GitHub. Ty robisz go tylko po jego wyraźnym „tak” w czacie. Gdy PR powstał jako szkic (draft, np. w chmurze), oznacz go jako gotowy (`gh pr ready <nr>`); gdy nie możesz, napisz użytkownikowi, że przed scaleniem trzeba kliknąć „Ready for review”. Autor git: nigdy prawdziwy e-mail, tylko adres noreply z GitHub albo `noreply@local`.
4. Brak GitHub albo remote: commit lokalnie i napisz to w odpowiedzi.

## Przerwa w połowie kroku
Gdy kończy się kontekst albo limit: commit tego, co działa, a w `docs/przekaz.md` zapisz, co zrobione, co nie i które pliki. Zaproponuj `/end`.

## Zakończenie
3 linijki: co działa, jak sprawdzisz (link albo kroki), następny krok. Dodaj, jak zobaczyć nową wersję (szczegóły dla telefonu: paczka stacku). Model: domyślnie Opus (effort medium) - jakość przed oszczędnością. Gdy następny krok ma klasę Opus, a pracujesz na słabszym modelu, zaproponuj nową sesję na Opusie - zmiana modelu w trakcie rozmowy każe wczytać ją całą od nowa.
