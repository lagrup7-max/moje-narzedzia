---
name: nowy-projekt
description: Zakłada nowy projekt z szablonu (folder na D z numerem, CLAUDE.md, AGENTS.md, docs/STAN.md, kopia narzędzi do chmury, git i prywatne repo na GitHub z tematem moje-narzedzia).
disable-model-invocation: true
argument-hint: "<nazwa> [jedno zdanie opisu]"
---

# /nowy-projekt — projekt gotowy do pracy lokalnie i w chmurze

Skrypt: `../../scripts/nowy_projekt.py` względem folderu tego skilla (plugin `rdzen`). Działa tylko na laptopie.

1. Z argumentu weź nazwę (pierwsze słowo) i opis (reszta). Bez nazwy zapytaj o nią jednym pytaniem.
2. Uruchom: `python -I <skrypt> <nazwa> --opis "<opis>"` (Linux: `python3`). Opcje: `--bez-github`, `--publiczne` (tylko na wyraźną prośbę), `--gdzie <folder>`, `--bez-numeru`.
3. Pokaż wynik w 3 liniach: folder, repo GitHub (prywatne), czy kopia narzędzi jest w repo.
4. Zaproponuj przejście do nowego folderu (nowa sesja w tym folderze albo sesja w chmurze na tym repo). Pierwszy etap: pomysł i decyzje (etap 0).

Co robi skrypt i jak to naprawić: `docs/KOPIA-W-PROJEKTACH.md` w repo moje-narzedzia.
