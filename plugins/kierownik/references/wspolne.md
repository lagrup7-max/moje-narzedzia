# Wspólne zasady skilli kierownika (bramka, git, PR)

Czytają je `/pomysl`, `/plan-budowy`, `/budowa`, `/kontrola`, `/wdrozenie`. Jedna poprawka tutaj zamiast pięciu.

## 1. Bramka etapu (kod, nie pamięć)
- Skrypt: `../../scripts/etap.py` względem folderu skilla (plugin `kierownik`); Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/scripts/etap.py`.
- Uruchom z folderu projektu: `python3 <skrypt> sprawdz <etap>` (Windows: `python -I <skrypt> sprawdz <etap>`). Etapy: `plan`, `budowa`, `kontrola`, `wdrozenie`, `stan`.
- Wynik: linie `OK` / `UWAGA` / `BLOKADA`. BLOKADA = powiedz ją użytkownikowi prostym zdaniem i postąp tak, jak każe skill (zwykle: zaproponuj poprzedni etap i zakończ). Nie obchodź bramki po cichu.
- Gdy skrypt się nie uruchamia (brak Pythona), sprawdź warunki ręcznie według nagłówka skryptu i napisz, że bramka była ręczna.
- Przed zapisem `docs/STAN.md` na koniec etapu uruchom `sprawdz stan` - za długi STAN hook utnie przy starcie.

## 2. Gałęzie i push
- Na `main` nic nie zapisuj. Push tylko na gałąź roboczą; zapis na `main` tylko po pytaniu i „tak”.
- Przed commitem kończącym etap usuń `docs/przekaz.md`, jeśli był.
- Brak GitHub albo remote: commit lokalnie i napisz to w odpowiedzi.

## 3. PR
- Każdy etap i każdy krok budowy kończy się PR do `main`. Merge robi użytkownik na GitHub; Ty tylko po jego wyraźnym „tak” w czacie.
- Gdy PR powstał jako szkic (draft, np. w chmurze), oznacz go jako gotowy: `gh pr ready <nr>`. Gdy nie możesz, napisz użytkownikowi, że przed scaleniem trzeba kliknąć „Ready for review”.
- Nie subskrybuj PR i nie obserwuj go po zakończeniu etapu.

## 4. Autor commitów
- Nigdy prawdziwy e-mail. Gdy git nie ma autora: adres noreply z GitHub (`gh api user` → `<id>+<login>@users.noreply.github.com`) albo `noreply@local`, przez `git -c user.name=… -c user.email=… commit`.
