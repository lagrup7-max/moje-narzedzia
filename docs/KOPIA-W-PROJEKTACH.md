# Kopia narzędzi w projektach (chmura) — jak działa i jak naprawiać

> **Od 2026-12-06 zapas.** Główna droga do chmury: katalog moje-narzedzia dodany na koncie claude.ai (pkt 9).

Stan na 2026-12-06 (rdzen 0.2.1). Decyzje i ich historia: `D:\Claude\Claude-Code\PROJEKTY\007srodowisko-d\DECYZJE-I-FRAMEWORKI.md`.

## 1. Problem i rozwiązanie w 5 zdaniach
1. Sesja w chmurze Anthropic widzi tylko klon repo projektu. Nie widzi `~/.claude` ani pluginów zainstalowanych na laptopie.
2. Według dokumentacji (code.claude.com/docs/en/cloud-environments, tabela „What carries over”) chmura **nie dodaje** katalogów pluginów z `extraKnownMarketplaces` w `.claude/settings.json` repo. Dlatego pierwszy test (test-framework, wersja z `enabledPlugins`) nie zadziałał.
3. Chmura **czyta** natomiast `.claude/skills/` i hooki z `.claude/settings.json` (sesja z jednym repo).
4. `kopia.py` kopiuje więc wybrane skille i skrypty hooków z moje-narzedzia do repo projektu jako zwykłe pliki.
5. Na laptopie kopia jest wyłączona, bo te same narzędzia dają tam pluginy: hooki mają bramkę `CLAUDE_CODE_REMOTE`, a skille wyłącza `skillOverrides` w `.claude/settings.local.json`, który nie trafia do repo.

## 2. Pliki
| Gdzie | Plik | Rola |
|---|---|---|
| moje-narzedzia | `kopia.json` | **Lista**: które skille, skrypty i hooki trafiają do kopii, plus co pominięto i dlaczego. |
| moje-narzedzia | `plugins/rdzen/scripts/kopia.py` | Silnik: `zastosuj`, `sprawdz`, `odlacz`, `--auto` (hook). |
| moje-narzedzia | `plugins/rdzen/scripts/nowy_projekt.py` | `/nowy-projekt`: folder, szablon, git, kopia, repo GitHub, temat. |
| moje-narzedzia | `plugins/rdzen/szablon/` | Pliki startowe projektu (`gitignore` i `gitattributes` bez kropki, żeby nie działały w tym repo). |
| moje-narzedzia | `plugins/rdzen/skills/end/STAN-wzor.md` | Wzór STAN.md, jeden dla `/end` i `/nowy-projekt` (leży w skillu, bo skill `end` jest kopiowany do chmury). |
| moje-narzedzia | `plugins/rdzen/skills/kopia-narzedzi/`, `nowy-projekt/` | Komendy (tylko laptop). |
| moje-narzedzia | `plugins/rdzen/hooks/hooks.json` | SessionStart `startup` → `kopia.py --auto`. |
| moje-narzedzia | `.github/workflows/odswiez-kopie.yml` | Action: po pushu odświeża kopię we wszystkich repo z tematem `moje-narzedzia`. |
| projekt | `.claude/skills/<nazwa>/` | Kopie skilli (end, narzedzia, work-smart, prompt). |
| projekt | `.claude/narzedzia/` | Skrypty hooków, `wersja.json`, `README.md`. |
| projekt | `.claude/settings.json` | Blok `hooks` z bramką. Cudze hooki i ustawienia zostają. |
| projekt (tylko laptop) | `.claude/settings.local.json` | `skillOverrides: {"end": "off", ...}`; w `.gitignore`. |

## 3. Jak działa `kopia.py zastosuj`
1. Szuka źródła: `--zrodlo`, potem zmienna `MOJE_NARZEDZIA_ZRODLO`, potem repo, w którym leży skrypt, potem `~/.claude/plugins/marketplaces/moje-narzedzia`. Źródło = folder z `kopia.json` i `.claude-plugin/marketplace.json`. Hook na laptopie uruchamia skrypt z cache pluginu, więc bierze **opublikowaną** wersję z klonu katalogu, nie niewysłane zmiany z `D:\Claude\moje-narzedzia`.
2. Buduje plan: pliki skilli (bez `__pycache__`), skrypty, `README.md`, hooki. Skrót = sha256 ścieżek, treści i hooków (16 znaków).
3. Zapisuje tylko pliki, które się różnią. Usuwa pliki z poprzedniej `wersja.json`, których nie ma już w planie (np. po usunięciu skilla z `kopia.json`).
4. `settings.json`: usuwa hooki zawierające `/.claude/narzedzia/` i dopisuje nowe. Usuwa martwy wpis `extraKnownMarketplaces.moje-narzedzia` i `enabledPlugins *@moje-narzedzia`.
5. Dopisuje `.claude/settings.local.json` do `.gitignore`.
6. Bez `--ci` ustawia `skillOverrides` na laptopie. Skille usunięte z planu dostają override z powrotem.
7. Zapisuje `wersja.json`: `skrot`, `zrodlo_commit`, `zrodlo_data` (czas commita źródła), `skille`, `pliki`, `zaktualizowano`.
8. `--commit`: commit **tylko plików kopii** (`git commit --only -- <ścieżki>`), więc Twoje niezacommitowane zmiany zostają nietknięte. Gdy pliki są identyczne z HEAD, nie ma commita. `--push`: push, gdy gałąź ma upstream **i** nie ma na niej Twoich niewysłanych commitów (inaczej push pominięty z komunikatem — kopia nie publikuje cudzej pracy bez pytania).
9. Kopią bezpieczeństwa `settings.json` i innych zmienionych plików jest **commit** (`git show <commit> -- .claude/settings.json` pokazuje różnicę, `git revert <commit>` cofa). Dlatego skrypt nie robi plików `.bak`.

Hook w projekcie (wygenerowany):
```
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0; python3 "$CLAUDE_PROJECT_DIR/.claude/narzedzia/stan_start.py"
```
`CLAUDE_CODE_REMOTE` ma wartość `"true"` w chmurze i nie istnieje lokalnie (docs/hooks). Hooki działają w `sh` (Linux) i w Git Bash (Windows). Bez Git Bash Claude Code użyje PowerShell i ta składnia da błąd hooka (patrz pkt 7).

## 4. Odświeżanie: 3 drogi
| Droga | Kiedy | Szczegóły |
|---|---|---|
| Start sesji na laptopie | samo, przy `startup` | `kopia.py --auto` działa tylko w projekcie, który ma `.claude/narzedzia/wersja.json` (opt-in). Nie cofa wersji: gdy `zrodlo_data` w projekcie jest nowsza niż w źródle, nic nie robi. Gdy gałąź jest za zdalną, prosi o `git pull`, nie commituje. Push idzie w tle. Przy braku zmian milczy. |
| `/kopia-narzedzi` | na żądanie | `zastosuj --commit --push`; `sprawdz` (kod 1 = nieaktualna); `odlacz` (po pytaniu). |
| GitHub Action | po pushu do `main` w moje-narzedzia (zmiany w `plugins/**` lub `kopia.json`) albo ręcznie (Actions → Run workflow) | Klonuje każde repo właściciela z tematem `moje-narzedzia`, `zastosuj --ci --commit --push` na domyślnej gałęzi. Wymaga sekretu `PROJEKTY_TOKEN`. Bez niego kończy się ostrzeżeniem, nie błędem. |

### Sekret `PROJEKTY_TOKEN` (krok użytkownika, raz)
1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
2. Resource owner: Twoje konto. Repository access: **All repositories** (nowe projekty działają od razu) albo wybrane projekty. Expiration: np. 1 rok, wpisz datę do kalendarza.
3. Permissions → Repository: **Contents: Read and write**. Metadata: Read jest dodawane samo.
4. Skopiuj token → repo `moje-narzedzia` → Settings → Secrets and variables → Actions → New repository secret → nazwa `PROJEKTY_TOKEN`.
5. Test: Actions → „Odśwież kopię narzędzi w projektach” → Run workflow.

## 5. Typowe zadania
- **Nowe narzędzie ma działać w chmurze:** dopisz skill albo skrypt i hook do `kopia.json`, podnieś wersję pluginu, commit i push. Action odświeży projekty.
- **Usunąć narzędzie z chmury:** usuń wpis z `kopia.json`. Kopia usunie pliki z projektów przy następnym odświeżeniu.
- **Podłączyć istniejący projekt:** w jego folderze `/kopia-narzedzi`, potem `gh repo edit --add-topic moje-narzedzia`.
- **Odłączyć projekt:** `/kopia-narzedzi odlacz` i zdejmij temat w GitHub.
- **Sprawdzić wszystkie projekty z laptopa:** `python -I plugins/rdzen/scripts/kopia.py sprawdz --projekt <folder>`.

## 6. Testy (powtórz po zmianie kopia.py)
1. Klon testowy: `git clone <projekt> _robocze/test-kopia`, potem `kopia.py zastosuj --projekt _robocze/test-kopia`. Drugie uruchomienie ma pokazać „Zmienione pliki: 0”.
2. Bramka: polecenie hooka z `settings.json` w Git Bash bez zmiennej ma dać kod 0 i brak wyjścia. Z `CLAUDE_CODE_REMOTE=true` ma dać JSON ze STAN.
3. Skille na laptopie: `claude -p "ok" --model haiku --max-turns 1 --output-format stream-json --verbose` → zdarzenie `init`, lista `skills`. Mają być `rdzen:end` itd., a nie same `end`. Bez `settings.local.json` pojawia się `end` (kontrprobka zrobiona 2026-12-06).
4. Chmura: sesja na claude.ai/code na repo test-framework. (a) Zajawka ze STAN na start, (b) `/end` jest na liście komend, (c) polecenie z „wszystkie 40 plików” daje podpowiedź work-smart.

## 7. Znane ograniczenia i pułapki
- **Sesja z kilkoma repo** i wątki w „projektach” chmury **nie uruchamiają hooków** z repo (docs). Skille działają, STAN trzeba wtedy przeczytać ręcznie („przeczytaj docs/STAN.md”).
- Zmiana w moje-narzedzia dociera do chmury dopiero po odświeżeniu kopii i push. Sesja w chmurze pracuje na gałęzi, więc kopia w niej jest taka, jaka była w `main` w chwili startu.
- Skille w chmurze nie mają prefiksu (`/end`, nie `/rdzen:end`).
- `work-smart` w chmurze: brak `uruchom.ps1` (PowerShell) i `get_usage`. Działa `wywolaj.py` i `wsad.py`.
- Windows bez Git Bash: hook z bramką da błąd składni w PowerShell. Rozwiązanie w razie potrzeby: pole `"shell": "bash"` w hooku albo bramka w samym Pythonie.
- Laptop bez globalnej tożsamości git: skrypty biorą login i adres noreply z `gh api user`, a bez `gh` używają `moje-narzedzia <noreply@local>`.
- `profil.md` skilla `/prompt` (preferencje) trafia do każdego repo projektu. Repo są prywatne. Nie wpisuj tam danych wrażliwych.
- Konflikt: Action pushuje do `main` projektu, a Ty masz lokalne commity na `main` → zwykły `git pull` (zmiany kopii nie nachodzą na Twoje pliki).

## 8. Odrzucone warianty (szczegóły w DECYZJE-I-FRAMEWORKI.md)
- Katalog pluginów jako folder w repo (`extraKnownMarketplaces` z `directory`): chmura go pomija.
- Publiczne repo moje-narzedzia: odrzucone przez użytkownika (prywatność profilu i narzędzi).
- Skrypt startowy środowiska chmury (setup script) instalujący pluginy: działa przed startem Claude, ale jego wynik jest zapamiętywany na ok. 7 dni (snapshot), a kolejność względem klonu nie jest opisana w dokumentacji. Ryzyko starych wersji.
- Pluginy dodane na claude.ai/customize/plugins: oficjalna droga do pluginów w chmurze, ale dokumentacja nie mówi, czy obsługuje prywatne repo GitHub. Do sprawdzenia jako optymalizacja (pkt 9).

## 9. Wynik sprawdzenia (2026-12-06)
- claude.ai → Plugins → Add → Add marketplace → Add from a repository: prywatne `lagrup7-max/moje-narzedzia` **działa** (6 pluginów, „Sync automatically”). Dodane: Rdzen, Oszczedzanie, Prompty.
- W sesji w chmurze na test-framework działają skille z konta (`rdzen:end`) i ich hooki. Razem z kopią daje to duble (`end` + `rdzen:end`, podpowiedź work-smart 2×).
- **Decyzja użytkownika (06.12, A1): chmura korzysta z pluginów z konta; kopia odłączona w test-framework.** Ten mechanizm zostaje jako zapas (np. gdyby katalog na koncie przestał działać albo dla sesji bez konta). Testy 1–4 z pkt 6 zaliczone w chmurze.
