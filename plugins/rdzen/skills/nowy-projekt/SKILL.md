---
name: nowy-projekt
description: Zakłada nowy projekt z szablonu (folder na D z numerem, CLAUDE.md, AGENTS.md, docs/STAN.md, git i prywatne repo na GitHub; narzędzia w chmurze dają pluginy z konta claude.ai).
disable-model-invocation: true
argument-hint: "<nazwa> [jedno zdanie opisu]"
---

# /nowy-projekt — projekt gotowy do pracy lokalnie i w chmurze

Skrypt: `../../scripts/nowy_projekt.py` względem folderu tego skilla (plugin `rdzen`). Gdy tej ścieżki nie ma (Codex czyta skill przez link w `~/.agents/skills`, a `..` prowadzi wtedy obok linku), użyj `D:/Claude/moje-narzedzia/plugins/rdzen/scripts/nowy_projekt.py`. Działa tylko na laptopie.

1. Z argumentu weź nazwę (pierwsze słowo) i opis (reszta). Bez nazwy zapytaj o nią jednym pytaniem.
2. Uruchom: `python -I <skrypt> <nazwa> --opis "<opis>"` (Linux: `python3`). Opcje: `--bez-github`, `--publiczne` (tylko na wyraźną prośbę), `--gdzie <folder>`, `--bez-numeru`, `--kopia` (zapas: kopia narzędzi w repo, tylko gdy pluginy z konta w chmurze nie działają).
3. Pokaż wynik w 2 liniach: folder i repo GitHub (prywatne).
4. Zaproponuj przejście do nowego folderu (nowa sesja w tym folderze albo sesja w chmurze na tym repo). Pierwszy etap: pomysł i decyzje (etap 1, komenda `/pomysl`).

Szczegóły skryptu: nagłówek `nowy_projekt.py`; zapasowa kopia: `docs/KOPIA-W-PROJEKTACH.md` w repo moje-narzedzia.
