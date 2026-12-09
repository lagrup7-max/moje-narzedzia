# moje-narzedzia

Prywatny katalog pluginów Claude Code: jedno źródło prawdy o moich narzędziach. Lista: [KATALOG.md](plugins/rdzen/skills/narzedzia/KATALOG.md) (w Claude: `/narzedzia`). Zasady: [ZASADY.md](ZASADY.md).

## Instalacja na laptopie
```
claude plugin marketplace add lagrup7-max/moje-narzedzia
claude plugin install rdzen@moje-narzedzia
claude plugin install kierownik@moje-narzedzia
claude plugin install jakosc@moje-narzedzia
claude plugin install stack-strona-statyczna@moje-narzedzia
claude plugin install oszczedzanie@moje-narzedzia
claude plugin install prompty@moje-narzedzia
claude plugin install powiadomienia@moje-narzedzia
claude plugin install pasek-kierownika@moje-narzedzia
claude plugin install mody-oszczedzajace@moje-narzedzia
claude plugin install straznik-d@moje-narzedzia
claude plugin install straznik-kolizji@moje-narzedzia
```
Przed GitHubem (test lokalny): `claude plugin marketplace add D:\Claude\moje-narzedzia`.

## W projekcie (także w chmurze)
Chmura Anthropic pomija katalog pluginów wpisany w `.claude/settings.json` projektu, ale **wczytuje katalog dodany na koncie**: claude.ai → Plugins → Add → Add marketplace → Add from a repository → `lagrup7-max/moje-narzedzia` (Sync automatically). Lista pluginów dodanych na koncie: [KATALOG.md](plugins/rdzen/skills/narzedzia/KATALOG.md) (sprawdzone 2026-12-06: skille i hooki działają w sesji w chmurze).
- Nowy projekt: `/nowy-projekt <nazwa> [opis]` (bez kopii w repo).
- Zapas, gdyby pluginy z konta nie działały: dawna kopia narzędzi w repo jest w znaczniku git `zapas-kopia` (przywrócenie: `git checkout zapas-kopia -- plugins/rdzen/scripts/kopia.py kopia.json docs/KOPIA-W-PROJEKTACH.md plugins/rdzen/skills/kopia-narzedzi .github/workflows/odswiez-kopie.yml`).

## Testy zachowania skilli (przed wydaniem kierownik i jakosc)
Z PowerShell (scaffold potrzebuje Git Bash w PATH; raport zostaje lokalnie):
```
$env:PATH = "C:\Program Files\Git\usr\bin;" + $env:PATH
claude plugin eval plugins\kierownik --scaffold --trust-plugin --no-publish --runs 1 --allow-tools Edit Agent
```
To samo dla `plugins\jakosc`. Na Windows runner nie pozwala na Bash (brak piaskownicy), więc testy nie uruchamiają `etap.py` - bramkę sprawdza jej własny test w Action. Próg: każdy przypadek 100% (domyślne `--threshold 1.0`, kod wyjścia 1 = nie wydawaj). Pełny pomiar: bez `--runs 1` (3 przebiegi na przypadek, z porównaniem bez pluginu).

## Aktualizacja
Edycja tylko tutaj → zwiększ `version` w `plugin.json` → wiersz w [CHANGELOG](plugins/rdzen/CHANGELOG.md) → commit i push (Action „Kontrola repo” sprawdza spójność; lokalnie: `python -I scripts/kontrola_repo.py --baza origin/main`) → `/aktualizuj`. Nowy plugin: wpis w `.claude-plugin/marketplace.json` (z niego czyta auto-aktualizacja), wiersz w KATALOG.md, dodanie na koncie claude.ai.
