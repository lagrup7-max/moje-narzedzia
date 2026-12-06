# moje-narzedzia

Prywatny katalog pluginów Claude Code: jedno źródło prawdy o moich narzędziach. Lista: [KATALOG.md](plugins/rdzen/skills/narzedzia/KATALOG.md) (w Claude: `/narzedzia`). Zasady: [ZASADY.md](ZASADY.md).

## Instalacja na laptopie
```
claude plugin marketplace add lagrup7-max/moje-narzedzia
claude plugin install rdzen@moje-narzedzia
claude plugin install oszczedzanie@moje-narzedzia
claude plugin install prompty@moje-narzedzia
claude plugin install powiadomienia@moje-narzedzia
claude plugin install panel-postepu@moje-narzedzia
claude plugin install pasek-kierownika@moje-narzedzia
```
Przed GitHubem (test lokalny): `claude plugin marketplace add D:\Claude\moje-narzedzia`.

## W projekcie (także w chmurze)
Chmura Anthropic **nie instaluje** pluginów z katalogu wskazanego w `.claude/settings.json` projektu. Dlatego projekt dostaje **kopię** narzędzi jako zwykłe pliki `.claude/` (działa tylko w chmurze, na laptopie jest wyłączona).
- Nowy projekt: `/nowy-projekt <nazwa> [opis]`. Istniejący projekt: `/kopia-narzedzi`.
- Co trafia do kopii: [kopia.json](kopia.json). Jak to działa i jak naprawiać: [docs/KOPIA-W-PROJEKTACH.md](docs/KOPIA-W-PROJEKTACH.md).
- Odświeżanie: samo przy starcie sesji na laptopie, GitHub Action po każdym pushu tutaj (repo z tematem `moje-narzedzia`), albo `/kopia-narzedzi`.

## Aktualizacja
Edycja tylko tutaj → zwiększ `version` w `plugin.json` → commit i push → `claude plugin marketplace update moje-narzedzia`.
