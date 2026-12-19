---
name: end
description: Zapisuje w repo stan pracy w połowie etapu (docs/przekaz.md + docs/STAN.md + commit), żeby nowa sesja, także w chmurze lub w ChatGPT/Codex, kontynuowała bez wklejania promptów.
disable-model-invocation: true
argument-hint: "[krótka uwaga do następnej sesji]"
---

# /end — zapis stanu przed przerwą

Cel: następna sesja (po `/clear`, na telefonie, w chmurze albo w Codex) zaczyna dokładnie tu, czytając tylko 2 krótkie pliki. Hook `rdzen` wczyta je sam przy starcie.

## Kroki
1. Ustal fakty, nie zgaduj: `git status --short`, `git diff --stat`, ostatnie commity (`git log --oneline -5`) i to, co ustalono w tej rozmowie.
2. Zapisz `docs/przekaz.md` (nadpisz, maks. 40 linii) **zawsze**, także gdy nic nie zostało do zrobienia albo od poprzedniego /end była tylko krótka wymiana zdań - wtedy w pustych sekcjach wpisz „brak - nic do przekazania”. Dlaczego: światełko paska świeci na zielono („zapisane”, bezpieczny /clear) dopiero, gdy przekaz i STAN są zapisane po ostatniej wiadomości użytkownika i zatwierdzone w git. Wzór:
   ```
   # Przekaz — <RRRR-MM-DD GG:MM>, <narzędzie: Claude/Codex>
   Etap: <numer i nazwa etapu> · Artefakt: <np. docs/plan.md, krok 3>
   ## Zrobione w tej sesji
   - …
   ## Następny krok (pierwsza czynność nowej sesji)
   - …
   ## Otwarte decyzje [ty]
   - … (albo „brak”)
   ## Pliki do przeczytania na start (tylko te)
   - …
   ## Uwaga użytkownika
   <argument komendy, jeśli podany>
   ```
3. Zaktualizuj `docs/STAN.md` (zawsze, choćby tylko „Ostatnia zmiana”): sekcje „Faza”, „Następny krok” i „Ostatnia zmiana”, a do sekcji decyzji dopisz każdą decyzję podjętą w tej sesji z użytkownikiem (data, jedno zdanie), której jeszcze nie ma w plikach - po `/clear` przepadnie to, czego nie ma w plikach. Plik ma mieścić się na jednym ekranie: do 60 linii i 4000 znaków (dłuższy hook przytnie przy starcie, zaczynając od mniej ważnych sekcji). Szczegóły trzymaj w artefaktach etapu, nie w STAN; komórki tabeli „Statusy” po kilka słów. Jeśli STAN.md nie istnieje, utwórz go ze wzoru `STAN-wzor.md` z folderu tego skilla.
4. Zapisz zmiany: `git add docs/przekaz.md docs/STAN.md` + pliki pracy, `git commit -m "end: <etap> — <następny krok>"`. Pliki pracy pushuj tylko na gałąź roboczą; na `main` zapytaj.
5. Gdy pracujesz na gałęzi innej niż `main` i repo ma remote (zwykle w chmurze), nowa sesja startuje z `main` i przekazu nie zobaczy. Dlatego (stała zgoda użytkownika 07.12.2026) zanieś na `main` **tylko** `docs/STAN.md` i `docs/przekaz.md`: `git checkout main && git pull --ff-only`, `git checkout <gałąź> -- docs/STAN.md docs/przekaz.md`, `git commit -m "end: stan i przekaz"` (bez innych plików), `git push origin main`, `git checkout <gałąź>`. Gdy push na `main` zostanie odrzucony, wróć na gałąź i napisz: „żeby nowa sesja to zobaczyła, scal PR (link)”.
6. Odpowiedz 2 liniami: co zapisano (i czy trafiło na `main`) + „Możesz zrobić /clear albo otworzyć nową sesję — stan wczyta się sam”.

## Zasady
- Bez transkrypcji i dzienników: historia jest w git i w historii sesji.
- Bez danych prywatnych i sekretów w przekazie.
- Po wznowieniu i zakończeniu etapu następna sesja usuwa `docs/przekaz.md` w tym samym commicie, w którym aktualizuje STAN. Gdy przekaz leży na `main`, usunięcie też zanieś na `main` tak jak w kroku 5 (inaczej każda kolejna sesja wczyta stary przekaz).
