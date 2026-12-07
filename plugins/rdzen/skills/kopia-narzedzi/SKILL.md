---
name: kopia-narzedzi
description: Wgrywa albo odświeża w bieżącym projekcie kopię narzędzi z moje-narzedzia (skille i hooki działające w sesji w chmurze), sprawdza jej stan albo ją odłącza.
disable-model-invocation: true
argument-hint: "[sprawdz|odlacz] — bez argumentu: wgraj/odśwież"
---

# /kopia-narzedzi — narzędzia w chmurze dla tego projektu

Chmura nie widzi pluginów z laptopa, więc projekt dostaje ich kopię w `.claude/` (działa tylko w chmurze). Opis: `docs/KOPIA-W-PROJEKTACH.md` w repo moje-narzedzia.

Skrypt: `../../scripts/kopia.py` względem folderu tego skilla (w pluginie `rdzen`). Gdy tej ścieżki nie ma (Codex: skill przez link w `~/.agents/skills`), użyj `D:/Claude/moje-narzedzia/plugins/rdzen/scripts/kopia.py`.

1. Bez argumentu: `python3 <skrypt> zastosuj --commit --push` (Windows: `python -I`), w katalogu projektu. Projekt musi być repo git; gdy nie jest, powiedz to i zaproponuj `/nowy-projekt` albo `git init`.
2. `sprawdz`: `python3 <skrypt> sprawdz` — powiedz, czy kopia jest aktualna.
3. `odlacz`: najpierw zapytaj użytkownika (usuwa kopię z repo), potem `python3 <skrypt> odlacz --commit --push`.
4. Gdy push się nie udał (gałąź bez upstream, odrzucony), powiedz to jednym zdaniem z przyczyną.
5. Jeśli repo projektu na GitHub nie ma tematu `moje-narzedzia`, zaproponuj `gh repo edit --add-topic moje-narzedzia` — dzięki temu GitHub Action odświeży kopię sam po każdej zmianie narzędzi.

Odpowiedź: 2 linie — co się zmieniło (liczba plików, wersja) i czy poszło na GitHub.
