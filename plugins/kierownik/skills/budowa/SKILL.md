---
name: budowa
description: Etap 4 projektu (budowa) - wykonuje jeden krok z docs/plan.md (gałąź, test, kod, przegląd niezależnego recenzenta, dowód), oznacza go jako zrobiony, aktualizuje STAN i otwiera PR do sprawdzenia przez użytkownika.
disable-model-invocation: true
argument-hint: "[numer kroku]"
---

# /budowa - jeden krok planu na jedno wywołanie

Użytkownik nie programuje. Robisz jeden krok, pokazujesz dowód i mówisz, jak sprawdzić efekt samemu.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Przeczytaj `docs/STAN.md`, `docs/przekaz.md` (jeśli jest), `docs/plan.md` i `docs/projekt.md` (jeśli jest; wtedy też wybraną makietę i `makiety/wyglad.css`). Bez planu (ani w folderze, ani na żadnej gałęzi) zaproponuj `/plan-budowy` i zakończ.
**Plan musi być na `main`** (każdy krok to gałąź od `main`, więc bez scalonego planu krok nie widzi `docs/plan.md` ani `docs/pomysl.md`). Sprawdź gałąź główną, nie folder: gdy jest remote, `git fetch origin main`, potem bramka `sprawdz budowa`. Gdy BLOKADA mówi, że planu nie ma na `main`, znajdź PR planu (`gh pr list --state open`, jeśli działa) i napisz tylko: „Plan nie jest jeszcze scalony. Scal PR planu (link) - kliknij „Merge” na GitHub (gdy PR jest szkicem, najpierw „Ready for review”) - i wpisz `/budowa` ponownie.” Potem zakończ, bez pracy nad krokiem. Krok to numer z argumentu albo pierwszy `[ ]`. Gdy wszystkie mają `[x]`, powiedz, że budowa skończona, i zaproponuj kontrolę i wdrożenie. Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki (zasady techniczne stacku). Przeczytaj `../../references/standard.md` (Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md`): zasady 1-6 zawsze, wyższe według linii `Poziom:` w CLAUDE.md. Gdy krok potrzebuje czegoś z sekcji „Co musisz przygotować” w planie, a użytkownik tego nie dostarczył, zapytaj, zanim zaczniesz: wszystko w jednej wiadomości. O zgody z sekcji „Stałe zgody” CLAUDE.md nie pytasz (`wspolne.md` §5). Czego użytkownik jeszcze nie dał, a nie blokuje kodu (np. klucz potrzebny dopiero na podglądzie), nie czekaj - buduj i zbierz to w jeden blok ⏳ na końcu.

## 2. Praca
1. Gałąź `budowa/krok-N` od aktualnego `main` (albo kontynuuj istniejącą). Na `main` nic nie zapisuj. Każdy krok dostaje własny PR, nie dopisuj go do PR pomysłu ani planu. Gdy repo nie ma `main` (puste), zatrzymaj się i poproś użytkownika o zgodę na pierwszy commit na `main`.
2. **Wiedza** (poziom firmowy i publiczny): gdy krok dotyka logowania, uprawnień, danych, płatności, bezpieczeństwa, formularzy, wyglądu albo wydajności, a w `docs/wiedza/` nie ma ważnego pliku na ten temat, wywołaj skill `kierownik:wiedza` z argumentem `krok`. Gdy plik jest, przeczytaj go. Weryfikacje z pliku wchodzą do testów kroku. Inny krok - pomiń.
3. Zacznij od sprawdzenia: test albo prosty skrypt, który odtwarza „Jak sprawdzisz” z planu. Uruchom go i zobacz, że nie przechodzi.
4. Pisz kod małymi częściami. Po każdej działającej części zrób commit. Gdy jest projekt: wygląd jak w wybranej makiecie, kolory i odstępy tylko ze zmiennych `makiety/wyglad.css`, każdy ekran ze stanami z `docs/projekt.md`.
5. Przy błędzie postępuj według `jakosc:szukanie-bledu`: najpierw przyczyna, potem jedna zmiana naraz; po 3 nieudanych poprawkach `kierownik:wiedza utkniecie`. Zanim powiesz „gotowe”, postępuj według `jakosc:sprawdz-przed-gotowe`: uruchom sprawdzenie i pokaż wynik.
6. Gdy krok okaże się większy niż w planie (np. potrzebuje nowej usługi albo kosztu), zatrzymaj się i zapytaj. Nie rozszerzaj zakresu po cichu.
7. Każdy krok podbija numer wersji widoczny w aplikacji (np. w stopce), żeby użytkownik wiedział, którą wersję widzi. PR-y nie zmieniają plików z danymi, które aplikacja zapisuje na żywo.
8. Instrukcje do cudzych stron (GitHub, ustawienia kont) pisz po nazwach pól i „wpisz X w wyszukiwarkę”, nie po położeniu przycisków - formularze się zmieniają.
9. Klucze, hasła i dane logowania tylko w zmiennych środowiskowych albo w ustawieniach usługi, nigdy w repo. Gdy krok wymaga klucza z terminem ważności, zaproponuj długi termin (np. rok) i wpisz datę wygaśnięcia do `docs/STAN.md` - bez niej aplikacja przestanie działać bez ostrzeżenia. Gdy trzeba założyć konto albo coś kupić, zrobi to użytkownik.

## 3. Przegląd kroku (niezależny recenzent)
Gdy testy kroku przechodzą, zanim oznaczysz krok jako zrobiony. Przegląd jest częścią tej komendy: wywołanie `/budowa` to zgoda na niego, nie pytaj o nią osobno (także przy regułach typu „subagent = zadanie L”). Robisz go zawsze, na każdym modelu sesji - chodzi o oko, które nie widziało rozmowy.
1. **Recenzent:** nowy subagent (nie kopia rozmowy, nie `fork`), `model` = klasa kroku z `docs/plan.md` (Opus albo Sonnet; brak klasy = Opus). Dostaje w poleceniu tylko: zmiany kroku (`git diff main...HEAD`), cel kroku i „Jak sprawdzisz”, zasady standardu 1-6 i zasady poziomu projektu, pliki `docs/wiedza/` dotyczące kroku, a gdy jest projekt - opis ekranów z `docs/projekt.md` i `makiety/wyglad.css`.
2. **Zadanie recenzenta:** szuka błędów, nie chwali; niczego nie zmienia. Sprawdza: czy zmiany robią to, co „Jak sprawdzisz”, i czy test to naprawdę sprawdza; bezpieczeństwo (sekrety, dane wpisane przez użytkownika jako kod, uprawnienia); prostotę (zbędny kod, zakres poza krokiem); zgodność z projektem wyglądu. Zwraca tylko tabelę, najwyżej 10 wierszy: waga (krytyczne/ważne/drobne, jak w `/kontrola`; naruszenie zasad 2, 5 i 8 standardu = krytyczne), plik:linia, co jest źle, jak to sprawdzić. Brak uwag = „brak uwag”.
3. **Sprawdź każdą uwagę**, zanim coś zmienisz - recenzent też się myli. Potwierdź ją w kodzie albo testem. Niepotwierdzona = „odrzucona” z powodem w jednym zdaniu.
4. **Krytyczne blokują PR:** popraw, uruchom testy, daj poprawki temu samemu recenzentowi jeszcze raz (jeden raz). Gdy krytyczna uwaga zostaje, nie otwieraj PR - commit tego, co jest, opisz problem użytkownikowi i zapytaj, co dalej. Ważne w zakresie kroku popraw; poza zakresem dopisz do `docs/plan.md` jako nowy krok `[ ]`. Drobne wypisz w opisie PR.
5. Bez subagenta (np. Codex): przejrzyj zmiany sam według punktu 2, osobno od pisania, i napisz w PR „przegląd bez niezależnego recenzenta”.

## 4. Koniec kroku
1. `docs/plan.md`: zmień `[ ]` na `[x]` i dopisz „Dowód: <wynik testu / adres podglądu>”. Gdy nie możesz sam otworzyć adresu albo zmienić ustawienia (np. GitHub Pages z chmury), podaj użytkownikowi jedno polecenie do wklejenia na laptopie (np. `curl -s -o NUL -w "%{http_code}" <adres>`) albo dokładne kliknięcia. Jego wynik wpisz jako „Dowód (od użytkownika)”.
2. `docs/STAN.md`: Faza „etap 4 budowa - krok N z M”, Następny krok „/budowa (krok N+1: <cel>) - <klasa z planu: Opus/Sonnet>” albo „/kontrola - Opus” po ostatnim kroku, Ostatnia zmiana.
3. `sprawdz stan`, potem commit, push gałęzi i PR do `main` według `wspolne.md` (przekaz, scalenie według stałej zgody albo przez użytkownika, szkic → gotowy, brak remote, autor - nigdy prawdziwy e-mail). Ze stałą zgodą na scalanie, gdy sprawdzenia są zielone, krok nie czeka na nic od użytkownika, a migracje są już na produkcji: scal sam i sprawdź produkcję. W opisie PR: co działa, **Jak sprawdzisz**, dowód, linia „Przegląd: <model>, N uwag, poprawione X, odrzucone Y (powody)” i drobne uwagi.
4. Gdy repo ma `.github/workflows/` (szablon: testy i skan sekretów; paczka stacku: też zrzuty ekranów), poczekaj na wynik: `gh pr checks <numer> --watch` (w tle). Czerwony = popraw przed oznaczeniem PR jako gotowy; znaleziony sekret = nie scalaj, zgłoś użytkownikowi (klucz trzeba unieważnić, samo usunięcie z kodu nie wystarczy). Wynik dopisz do opisu PR: „Action: zielony” albo co nie przeszło.

## Przerwa w połowie kroku
Gdy kończy się kontekst albo limit: commit tego, co działa, a w `docs/przekaz.md` zapisz, co zrobione, co nie i które pliki. Zaproponuj `/end`.

## Zakończenie
3 linijki: co działa, jak sprawdzisz (link albo kroki), następny krok. Gdy przegląd dał uwagi krytyczne lub ważne, dodaj linię „Przegląd:” i każdą nazwij z wagą, prostymi słowami (np. „krytyczna: wpisany tekst trafiał na stronę jako kod - poprawione”) - samo „N uwag, X poprawionych” nie wystarcza. To samo w przerwie w połowie kroku. Dodaj, jak zobaczyć nową wersję (szczegóły dla telefonu: paczka stacku). Model: domyślnie Opus (effort medium) - jakość przed oszczędnością. Gdy następny krok ma klasę Opus, a pracujesz na słabszym modelu, zaproponuj nową sesję na Opusie - zmiana modelu w trakcie rozmowy każe wczytać ją całą od nowa.
