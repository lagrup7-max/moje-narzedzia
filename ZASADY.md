# Zasady repozytorium moje-narzedzia

To repo jest **jedynym źródłem prawdy** o narzędziach Claude Code (skille, hooki, agenci, mody) i ich odpowiednikach dla Codex/ChatGPT.

1. Narzędzia edytujemy tylko tutaj (lokalna kopia: `D:\Claude\moje-narzedzia`), potem commit, push i aktualizacja katalogu (`claude plugin marketplace update moje-narzedzia`).
2. Nowy albo zmieniony skill, hook lub agent w innym miejscu (`~/.claude/...`, `.claude/` projektu) kończy się pytaniem do użytkownika: dopisać do moje-narzedzia czy zostawić tylko w projekcie? Przypomina o tym hook strażnika z pluginu `rdzen`.
3. Każde narzędzie ma wiersz w `plugins/rdzen/skills/narzedzia/KATALOG.md`: co robi, kiedy użyć, gdzie działa, zakres.
4. Nie tworzymy skilli na claude.ai (trzecie źródło). Kopia do zwykłych czatów to świadomy wyjątek, oznaczony w KATALOG.md.
5. Skille: krótki SKILL.md (rdzeń do ok. 60 linii, reszta w `references/`), opis w jednym zdaniu, skille tylko na komendę z `disable-model-invocation: true`. Wyjątek: skille dyscypliny, które muszą włączać się same w odpowiedniej chwili (plugin `jakosc`: `szukanie-bledu`, `sprawdz-przed-gotowe`; decyzja użytkownika 06.12.2026) oraz paczki stacku, które wczytują się same, gdy CLAUDE.md projektu ma linię `Paczka stacku: <nazwa>` (decyzja użytkownika 06.12.2026). Ścieżki względne do folderu skilla, bez ścieżek z nazwą użytkownika.
6. Skrypty: Python bez dodatkowych bibliotek, działający na Windows i Linux (chmura). Hooki wołają `python3 -I … || python -I …` (`-I` = bez zmiennych i bibliotek użytkownika; skrypt sam ustawia UTF-8 i nie importuje plików obok bez `sys.path`).
7. Żadnych sekretów w repo (tokeny, nazwy kanałów, hasła). Konfiguracja prywatna zostaje w `~/.claude/` poza repo.
8. Wersja pluginu (`plugin.json` → `version`) rośnie przy każdej zmianie, która ma dotrzeć do instalacji (poza `evals/`).
9. Chmura dostaje narzędzia przez **pluginy z tego katalogu dodane na koncie claude.ai** (od 2026-12-06; lista pluginów na koncie: tylko w `KATALOG.md`). Nowe narzędzie do chmury: w jednym z tych pluginów albo dodaj nowy plugin na koncie (i dopisz go w KATALOG.md); sprawdź, że działa na Linuksie bez ścieżek Windows. Dawna kopia narzędzi w repo jest w znaczniku git `zapas-kopia` (nie łącz jej z pluginami z konta - duble).
10. Commit w tym repo: tożsamość `-c user.name=... -c user.email=...` (na laptopie git nie ma globalnej tożsamości); skrypty robią to same (`wspolne.tozsamosc` w `plugins/rdzen/scripts`).
12. Każda wersja pluginu ma wiersz w `plugins/rdzen/CHANGELOG.md`. Spójność repo (JSON, wersje, KATALOG, CHANGELOG, testy skryptów) sprawdza `scripts/kontrola_repo.py` - GitHub Action przy każdym push i PR.
13. Zachowanie skilli `kierownik` i `jakosc` testują przypadki w `plugins/<plugin>/evals/` (`claude plugin eval`). Uruchom je przed podniesieniem wersji tych pluginów (polecenie w README); wynik poniżej progu = nie wydawaj.
11. Codex dostaje skille przez linki w `~/.agents/skills` do folderów skilli w tym repo (od 2026-12-07). Robi je `plugins/rdzen/scripts/codex_skills.py zastosuj` (też samo po auto-aktualizacji). Nazwy skilli muszą być unikalne w całym repo. Skill, który sięga poza swój folder (`../../…`), podaje też ścieżkę w `D:/Claude/moje-narzedzia/…` - przez link `..` prowadzi obok linku, nie do repo. Zasady globalne dla Codex: `~/.codex/AGENTS.md` (zmiany za zgodą).
