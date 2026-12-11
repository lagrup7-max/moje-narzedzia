---
name: szukanie-bledu
description: ZAWSZE wywołaj ten skill jako pierwszy krok, gdy użytkownik zgłasza błąd, zły wynik, nieudany test lub dziwne działanie (także gdy błąd wygląda na prosty), zanim otworzysz kod do poprawki - daje procedurę: przyczyna, jedna zmiana naraz, stop po 3 nieudanych poprawkach.
---

# Szukanie błędu krok po kroku

<!-- Na podstawie obra/superpowers, skill systematic-debugging (MIT, (c) 2025 Jesse Vincent; LICENSE-superpowers w folderze pluginu). Skrócone i przetłumaczone. -->

**Żelazne prawo: żadnej poprawki bez znalezienia przyczyny.** Poprawka objawu to porażka, nawet gdy błąd wygląda na prosty albo jest pośpiech - zgadywanie trwa dłużej niż szukanie.

## Faza 1. Przyczyna (zanim cokolwiek zmienisz)
1. **Przeczytaj cały komunikat błędu** - ślad stosu, numery linii, ścieżki, kody. Często zawiera odpowiedź.
2. **Odtwórz błąd** - jakie dokładnie kroki? Czy za każdym razem? Nie da się odtworzyć → zbierz więcej danych, nie zgaduj.
3. **Sprawdź ostatnie zmiany** - `git diff`, ostatnie commity, nowe zależności, konfiguracja, różnice środowiska (Windows/Linux, laptop/chmura).
4. **System z kilku części** (skrypt → hook → program, API → baza) - na każdej granicy wypisz, co wchodzi i co wychodzi; jedno uruchomienie pokaże, *gdzie* się psuje. Dopiero potem badaj tę część.
5. **Śledź wartość wstecz** - błąd głęboko w kodzie: skąd przyszła zła wartość? Kto ją przekazał? Idź w górę aż do źródła i tam poprawiaj, nie w miejscu objawu.

## Faza 2. Wzorzec
- Znajdź podobny, **działający** kod w tym samym projekcie i porównaj. Wypisz każdą różnicę, nawet „nieważną”.
- Wzorujesz się na dokumentacji lub przykładzie → przeczytaj go w całości, nie po łebkach.

## Faza 3. Hipoteza
1. Zapisz jedną hipotezę: „Przyczyną jest X, bo Y”.
2. Sprawdź ją **najmniejszą możliwą zmianą**, jedna zmienna naraz.
3. Nie zadziałało → nowa hipoteza. Nie dokładaj kolejnych poprawek na wierzch.
4. Nie wiesz → powiedz wprost „nie rozumiem X” i szukaj dalej albo zapytaj.

## Faza 4. Poprawka
1. Najpierw **przypadek, który pokazuje błąd** (test albo krótki skrypt) - ma się wywalić przed poprawką.
2. **Jedna poprawka** w przyczynie. Bez „skoro już tu jestem” i bez porządków przy okazji.
3. Sprawdź: przypadek przechodzi, nic innego się nie zepsuło. Przed słowem „naprawione” - skill `sprawdz-przed-gotowe`.
4. **Licz próby.** Poprawka nie działa: < 3 → wróć do fazy 1 z nową wiedzą. **3 nieudane → STOP.** Każda poprawka odsłania problem gdzie indziej = złe podejście, nie zła hipoteza. Gdy jest skill `kierownik:wiedza`, najpierw wywołaj go z argumentem `utkniecie` (raz na błąd): jeśli przyniesie nową hipotezę ze źródłem, sprawdź ją jako jedyną czwartą próbę. Bez niego albo gdy nie pomogło: opisz użytkownikowi prostym językiem, co sprawdziłeś, i zapytaj, czy zmienić podejście, zanim spróbujesz kolejny raz.

## Czerwone flagi - wróć do fazy 1
- „Szybka poprawka teraz, zbadam później”, „spróbuję zmienić X i zobaczę”.
- Kilka zmian naraz, a potem uruchomienie.
- „To pewnie X” bez dowodu; lista poprawek bez badania.
- „Jeszcze jedna próba” po 2 nieudanych.
- Użytkownik pyta „czy to się w ogóle dzieje?”, „przestań zgadywać”, „utknęliśmy?” - zgadujesz zamiast badać.

## Gdy przyczyną jest środowisko
Błąd naprawdę zewnętrzny (sieć, czas, cudza usługa): zapisz, co zbadałeś, dodaj sensowną obsługę (ponowienie, limit czasu, czytelny komunikat). Zwykle jednak „brak przyczyny” = niedokończone szukanie.
