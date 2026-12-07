---
name: strona-statyczna
description: ZAWSZE wywołaj, gdy CLAUDE.md projektu ma linię „Paczka stacku: stack-strona-statyczna” i planujesz, budujesz, kontrolujesz albo wdrażasz projekt - daje sprawdzone w pilotażu zasady dla strony statycznej na GitHub Pages.
---

# Paczka stacku: strona statyczna na GitHub Pages

Stack: HTML, CSS i JavaScript bez serwera, hosting GitHub Pages, dane w repo GitHub (przez API z kluczem) albo w pamięci przeglądarki. Zasady pochodzą z pilotażu „lista zakupów” (06.12.2026).

## Repo i publikacja
- Darmowy plan GitHub publikuje Pages tylko z **repo publicznego**. Wzorzec: publiczne repo `<nazwa>-strona` (tylko kod strony) i prywatne repo projektu (docs, plan, dane). Upublicznienie to osobne pytanie o zgodę.
- W repo publicznym nie ma kluczy, danych osobowych ani `docs/` z decyzjami.
- Pages włączasz z gałęzi `main` (folder `/`). Puste repo najpierw dostaje `main` z pierwszym commitem, inaczej nie ma czego scalać.

## Czego sesja w chmurze nie zrobi (krok „[ty]” na laptopie)
| Czynność | Polecenie do wklejenia na laptopie |
|---|---|
| repo publiczne | `gh repo create <właściciel>/<nazwa>-strona --public` |
| włączenie Pages | `gh api -X POST repos/<właściciel>/<nazwa>-strona/pages -f "source[branch]=main" -f "source[path]=/"` |
| dowód, że strona działa | `curl -s -o NUL -w "%{http_code}" https://<właściciel>.github.io/<nazwa>-strona/` (oczekiwane 200) |
Sesja w chmurze może sama dodać drugie repo do pracy (dostęp aplikacji GitHub), ale nie otworzy adresu strony.

## Nowa wersja a telefon
- Przy każdym kroku podbij numer wersji w stopce i w adresach plików: `app.js?v=N`, `style.css?v=N`. GitHub Pages każe telefonowi trzymać pliki 10 minut, więc bez tego nowy `index.html` dostaje stary `app.js`.
- Service worker (praca bez sieci): strategia „najpierw sieć, bez cache” dla plików strony. Tylko komunikat „brak sieci” działa z pamięci.
- Jak zobaczyć nową wersję: zamknij aplikację całkiem i otwórz. Gdy nadal stara, usuń ikonę i dodaj ją od nowa z adresu z `?v=N`. Na iPhonie aplikacja z ikony ma osobną pamięć, więc klucz trzeba wkleić w niej jeszcze raz.
- Dodanie ikony: **iPhone** (Safari albo Edge) → Udostępnij → „Dodaj do ekranu początkowego”. **Android** (Chrome) → menu ⋮ → „Dodaj do ekranu głównego” albo „Zainstaluj aplikację”.

## Dane i klucze
- Dane zapisywane na żywo (np. `dane/lista.json`) leżą poza plikami zmienianymi przez PR-y. Najlepiej w osobnym repo, a co najmniej w pliku, którego PR-y nigdy nie dotykają. Inaczej scalenie PR nadpisze zmiany z telefonu.
- Zapis przez API GitHub: zawsze z `sha` ostatniej wersji pliku. Przy konflikcie (409/422) pobierz plik od nowa, nałóż zmianę i zapisz ponownie. Polskie znaki: kodowanie base64 z UTF-8, nie samo `btoa`.
- Klucz: GitHub → Settings → Developer settings → Fine-grained tokens. W polu „Expiration” wybierz długi termin (np. „Custom” i data za rok) - domyślny termin bywa krótki, a po nim aplikacja przestaje zapisywać. Wybierz „Only select repositories” i repo z danymi, potem „Add permissions”, w wyszukiwarce wpisz `Contents` i wybierz „Read and write”. Instrukcje podawaj po nazwach pól, nie po położeniu przycisków. Klucz trzymasz tylko w pamięci przeglądarki (localStorage), nigdy w repo. Datę wygaśnięcia zapisz w `docs/STAN.md` (i w UTRZYMANIE przy wydaniu).
- Klucz fine-grained widzi tylko repo swojego właściciela. Druga osoba potrzebuje klucza do repo, do którego ma dostęp (sprawdź testem we wczesnym kroku).
- Tekst od użytkownika wstawiaj przez `textContent`, nie `innerHTML`.

## Testy
- Testy w Node albo Pythonie na podstawionym API GitHub (fałszywy `fetch`). Sprawdzają logikę i konflikty zapisu.
- Takie testy nie złapią pamięci podręcznej telefonu ani wyglądu. To sprawdza użytkownik krokiem „Jak sprawdzisz” na prawdziwym telefonie.
