---
name: sprawdz-przed-gotowe
description: ZAWSZE wywołaj ten skill przed napisaniem, że coś działa, jest naprawione lub gotowe, oraz przed commitem, PR i zamknięciem zadania (także po drobnej poprawce) - wymusza uruchomienie sprawdzenia i podanie dowodu z wyniku.
---

# Sprawdź, zanim powiesz „gotowe”

<!-- Na podstawie obra/superpowers, skill verification-before-completion (MIT, (c) 2025 Jesse Vincent; LICENSE-superpowers w folderze pluginu). Skrócone i przetłumaczone. -->

**Żelazne prawo: żadnego „działa/gotowe” bez świeżego dowodu.** Jeśli w tej odpowiedzi nie uruchomiłeś sprawdzenia, nie wiesz, czy przechodzi.

## Bramka (przed każdym stwierdzeniem o sukcesie)
1. **Jakie polecenie to udowodni?** Wybierz je.
2. **Uruchom całe**, teraz (nie wynik sprzed zmian).
3. **Przeczytaj wynik**: kod wyjścia, liczba błędów, ostrzeżenia.
4. **Czy wynik potwierdza twierdzenie?** Nie → podaj prawdziwy stan z dowodem. Tak → podaj twierdzenie z dowodem.
5. Dopiero wtedy mów „gotowe”.

## Co jest dowodem
| Twierdzenie | Dowód | Za mało |
|---|---|---|
| Testy przechodzą | wynik testów: 0 błędów | wcześniejsze uruchomienie, „powinno” |
| Skrypt/program działa | uruchomienie, kod 0, oczekiwany wynik | „kod wygląda dobrze” |
| Błąd naprawiony | odtworzenie pierwotnego objawu: już nie występuje | zmieniony kod |
| Plik/konfiguracja poprawna | odczyt lub parsowanie (np. JSON się wczytuje) | sam zapis bez błędu |
| Subagent/sesja skończyła | `git diff` / pliki pokazują zmiany | raport „sukces” |
| Wymagania spełnione | lista z planu, punkt po punkcie | „testy przechodzą” |

## Czerwone flagi - stop, najpierw sprawdzenie
- Słowa „powinno”, „chyba”, „wygląda na to”.
- Zadowolenie przed sprawdzeniem („Super!”, „Gotowe!”).
- Commit, push albo PR bez uruchomienia.
- Zaufanie raportowi subagenta, częściowe sprawdzenie, „tylko ten raz”.

## Jak raportować
- Dobrze: „Uruchomiłem `python skrypt.py`: kod 0, wynik 42 wiersze - działa.”
- Źle: „Powinno już działać.”
- Nie dało się sprawdzić (brak środowiska, wymaga użytkownika) → powiedz wprost, czego nie sprawdziłeś i jak użytkownik może to zrobić.
