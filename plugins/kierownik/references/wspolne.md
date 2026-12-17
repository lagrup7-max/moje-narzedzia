# Wspólne zasady skilli kierownika (bramka, git, PR)

Czytają je `/pomysl`, `/plan-budowy`, `/budowa`, `/kontrola`, `/wdrozenie`. Jedna poprawka tutaj zamiast pięciu.

**Najpierw sprawdź sekcję „Stałe zgody” w CLAUDE.md projektu (§5).** Czynność, którą obejmuje, robisz bez pytania i tylko pokazujesz wynik.

## 1. Bramka etapu (kod, nie pamięć)
- Skrypt: `../../scripts/etap.py` względem folderu skilla (plugin `kierownik`); Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/scripts/etap.py`.
- Uruchom z folderu projektu: `python3 <skrypt> sprawdz <etap>` (Windows: `python -I <skrypt> sprawdz <etap>`). Etapy: `plan`, `budowa`, `kontrola`, `wdrozenie`, `stan`.
- Wynik: linie `OK` / `UWAGA` / `BLOKADA`. BLOKADA = powiedz ją użytkownikowi prostym zdaniem i postąp tak, jak każe skill (zwykle: zaproponuj poprzedni etap i zakończ). Nie obchodź bramki po cichu.
- Gdy skrypt się nie uruchamia (brak Pythona), sprawdź warunki ręcznie według nagłówka skryptu i napisz, że bramka była ręczna.
- Przed zapisem `docs/STAN.md` na koniec etapu uruchom `sprawdz stan` - za długi STAN hook utnie przy starcie.

## 2. Gałęzie i push
- Na `main` nic nie zapisuj. Push tylko na gałąź roboczą; zapis na `main` tylko po „tak” albo w zakresie stałej zgody (§5).
- Przed commitem kończącym etap usuń `docs/przekaz.md`, jeśli był.
- Przed commitem kończącym etap wpisz do sekcji decyzji w `docs/STAN.md` każdą decyzję podjętą w tej sesji z użytkownikiem (data, jedno zdanie), której nie ma w STAN ani w `docs/plan.md`. Po `/clear` przepadnie to, czego nie ma w plikach.
- Zapis `docs/STAN.md` i commit kończący etap rób jako ostatnie zmiany plików w turze; potem już tylko push, PR, scalenie i sprawdzenia. Wtedy pasek pokaże „/clear bezpiecznie”, a na końcu napisz „Zapisane, warto /clear”.
- Brak GitHub albo remote: commit lokalnie i napisz to w odpowiedzi.

## 3. PR
- Każdy etap i każdy krok budowy kończy się PR do `main`. Ze stałą zgodą na scalanie scalasz sam (squash) po zielonych sprawdzeniach i przeglądzie. Bez niej merge robi użytkownik, a ty scalasz tylko po wyraźnym „tak” w czacie.
- Gdy PR powstał jako szkic (draft, np. w chmurze), oznacz go jako gotowy: `gh pr ready <nr>`. Gdy nie możesz, napisz użytkownikowi, że przed scaleniem trzeba kliknąć „Ready for review”.
- Nie subskrybuj PR i nie obserwuj go po zakończeniu etapu.

## 4. Autor commitów
- Nigdy prawdziwy e-mail. Gdy git nie ma autora: adres noreply z GitHub (`gh api user` → `<id>+<login>@users.noreply.github.com`) albo `noreply@local`, przez `git -c user.name=… -c user.email=… commit`.

## 5. Zgody hurtem (decyzja użytkownika 10.12.2026)
- Użytkownik nie chce odpowiadać na pytania, które nie zmieniają efektu. Zgody zbiera się **raz**: w `/pomysl` dla całego projektu (pakiet niżej), a w `/plan-budowy` i na starcie kroku tylko to, czego pakiet nie obejmuje (np. nowa usługa, koszt).
- Projekt bez tej sekcji (założony przed 10.12.2026): zadaj pytanie o pakiet raz, na starcie najbliższego etapu albo kroku, i zapisz odpowiedź.
- Zapis: sekcja `## Stałe zgody` w CLAUDE.md projektu (jedna linia na zgodę) i wiersz w `docs/decyzje.md`. Przed każdym pytaniem o zgodę sprawdź tę sekcję.
- **Pakiet domyślny** (pytanie z rekomendacją „tak na wszystko”, użytkownik może odznaczyć punkty):
  1. scalanie własnych PR do `main` po zielonych sprawdzeniach i przeglądzie;
  2. zapis `docs/STAN.md` i `docs/przekaz.md` na `main`;
  3. migracje bazy produkcyjnej, które tylko dodają (nowe tabele i kolumny), uruchamiane przed scaleniem; migracja, która kasuje albo zmienia dane, to osobne pytanie;
  4. zmienne i ustawienia usługi hostingowej potrzebne krokowi (bez kupowania);
  5. zmiany środowiska chmury, zebrane w jedno okno: adresy podglądów wszystkich kroków planu naraz, w `/plan-budowy`;
  6. sprzątanie po wydaniu: scalone gałęzie i dane testowe (lista w raporcie, nie pytanie).
- Przeglądy subagentem i badanie w sieci, które przewiduje skill, są częścią komendy: nie pytaj o nie i nie wpisuj ich do pakietu.
- **Zawsze osobne pytanie** (zmienia efekt): koszt i zakup, upublicznienie (repo, dane, strona bez logowania), kasowanie danych produkcyjnych, wybory projektowe, dane od użytkownika (klucze, treści, e-maile).
- Czynności, które zrobi tylko użytkownik (konto, klucz, kliknięcie w panelu), zbierz na starcie etapu albo kroku w jeden blok ⏳ z instrukcjami, nie po kolei.

## 6. Wiedza (najlepsze praktyki)
- Skill `kierownik:wiedza` (Codex: `$wiedza`) bada najlepsze praktyki i zapisuje je w `docs/wiedza/`. Wołają go etapy: `/plan-budowy` (tryb `plan`), `/budowa` (tryb `krok`, a po 3 nieudanych poprawkach `utkniecie`), `/wdrozenie` (`przeglad`). Przy poziomie osobistym tryby `plan` i `krok` pomijasz.
- Badanie w sieci i subagent są częścią etapu, bez pytania o zgodę. Cudzych skilli nie instalujesz.

## 6. Darmowe minuty GitHub Actions (decyzja użytkownika 17.12.2026)
- Projekty mają być za darmo. Prywatne repo ma 2000 min/mies.; GitHub liczy każde zadanie co najmniej jako 1 minutę. Pilotaż strona-pokerowa zużył 1790 min w 16 dni, bo testy szły 3-4 razy na jedną zmianę.
- Sprawdzenia (`.github/workflows/kontrola.yml`) tylko przy PR i ręcznie: bez `push` (ani na gałąź, ani na `main`), bez zmian samych notatek (`docs/`, `*.md`), skan sekretów w jednym zadaniu z testami, `concurrency` z `cancel-in-progress`. Szablon w `rdzen/szablon/github/` już tak działa.
- Projekt ze starym szablonem (`on: push` bez ograniczeń albo osobne zadanie gitleaks): przy najbliższym kroku podmień plik na szablon i wpisz wiersz w `docs/decyzje.md`.
- Nowy workflow (np. zrzuty, kopie): tylko przy PR albo w harmonogramie nie częściej niż raz w tygodniu; nie dodawaj `push`. Wyczerpane minuty nie kosztują (bez karty GitHub nie obciąża), ale wyłączają sprawdzenia do końca miesiąca.
