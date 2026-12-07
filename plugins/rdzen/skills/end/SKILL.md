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
2. Zapisz `docs/przekaz.md` (nadpisz, maks. 40 linii), według wzoru:
   ```
   # Przekaz — <RRRR-MM-DD GG:MM>, <narzędzie: Claude/Codex>
   Etap: <nazwa etapu> · Zadanie: <ścieżka artefaktu, np. docs/active/<zadanie>/>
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
3. Zaktualizuj `docs/STAN.md`: sekcje „Faza”, „Następny krok” i „Ostatnia zmiana”. Plik ma mieścić się na jednym ekranie: do 60 linii i 4000 znaków (dłuższy hook przytnie przy starcie, zaczynając od mniej ważnych sekcji). Szczegóły trzymaj w artefaktach etapu, nie w STAN; komórki tabeli „Statusy” po kilka słów. Jeśli STAN.md nie istnieje, utwórz go ze wzoru `STAN-wzor.md` z folderu tego skilla.
4. Zapisz zmiany: `git add docs/przekaz.md docs/STAN.md` + pliki pracy, `git commit -m "end: <etap> — <następny krok>"`. Push zrób tylko na gałąź roboczą, nie na `main`; na `main` zapytaj.
5. Odpowiedz 2 liniami: co zapisano + „Możesz zrobić /clear albo otworzyć nową sesję — stan wczyta się sam”.

## Zasady
- Bez transkrypcji i dzienników: historia jest w git i w historii sesji.
- Bez danych prywatnych i sekretów w przekazie.
- Po wznowieniu i zakończeniu etapu następna sesja usuwa `docs/przekaz.md` w tym samym commicie, w którym aktualizuje STAN.
