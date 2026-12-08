# KATALOG narzędzi

Jedna linia na narzędzie. **Gdzie:** L = laptop (Windows), C = chmura Anthropic, X = Codex/ChatGPT. **Zakres:** globalnie / projekt / na żądanie. W chmurze działają pluginy dodane na koncie claude.ai (Plugins): rdzen, kierownik, jakosc, oszczedzanie, prompty, stack-strona-statyczna, pasek-kierownika (jedyna lista - inne pliki tu odsyłają). Etapy projektu: 1 pomysł → 2 projekt (makiety) → 3 plan → 4 budowa → 5 kontrola → 6 wydanie → 7 rozwój.

| Narzędzie | Plugin | Co robi | Kiedy użyć | Gdzie | Zakres |
|---|---|---|---|---|---|
| `/narzedzia` | rdzen | Pokazuje ten katalog prostym językiem i poleca narzędzie do Twojego zadania. | „co mam do dyspozycji?” | L C X | na komendę |
| hook stanu (SessionStart) | rdzen | Przy starcie i po `/clear` wczytuje `docs/STAN.md` i `docs/przekaz.md` (limit 60 linii i 4000 znaków; dłuższy STAN: najpierw najważniejsze sekcje, pominięte wymienione z nazwy). | samo | L C | globalnie i w projektach |
| `/end` | rdzen | Zapisuje stan przed przerwą (docs/przekaz.md + docs/STAN.md) i commituje; w chmurze te 2 pliki trafiają też na `main`. Po `/clear` wystarczy napisać „działamy dalej”. | przerwa, zmiana urządzenia, przejście na Codex | L C X | na komendę |
| auto-aktualizacja (SessionStart, laptop) | rdzen | Przy starcie pobiera nowe wersje do D:\Claude\moje-narzedzia (Codex) i w tle aktualizuje pluginy; przypomina o niewysłanych zmianach. | samo | L | globalnie |
| `/aktualizuj` | rdzen | Od razu: nowe wersje na laptopie i w Codex, „Check for updates” na koncie claude.ai (chmura), tabela wersji GitHub / D / zainstalowane. Wersje widać też w ostatniej linii zajawki; co nowego: CHANGELOG (w `/narzedzia`). | po wydaniu narzędzi, brak nowej funkcji w chmurze | L C X | na komendę |
| skille w Codex | rdzen | Linki `~/.agents/skills` do skilli z tego repo: Codex ma te same skille (`$nazwa`). Odświeżane same po auto-aktualizacji; ręcznie: `python -I plugins/rdzen/scripts/codex_skills.py zastosuj`. | samo; nowy skill w repo | L X | globalnie |
| strażnik (PostToolUse) | rdzen | Przy zmianie skilla, hooka lub agenta poza tym repo każe zapytać, czy dopisać tutaj. | samo | L | globalnie |
| `STAN-wzor.md` (w skillu `/end`) | rdzen | Wzór pliku stanu (1 ekran). | nowy projekt | L C X | wzór |
| `/nowy-projekt` | rdzen | Zakłada projekt: folder NNNnazwa na D, CLAUDE.md, AGENTS.md, docs/STAN.md, decyzje.md, git, prywatne repo GitHub. | nowy pomysł / aplikacja | L | na komendę |
| `/pomysl` | kierownik | Etap 1: przepytuje o pomysł (pytanie po pytaniu z rekomendacją), dla firmowych i publicznych brief (miara sukcesu, alternatywy z sieci, ryzyka prawne, koszt), ocenia czy budować, daje 2-3 stacki; zapisuje docs/pomysl.md, decyzje, STAN. | nowy projekt, zaraz po `/nowy-projekt` | L C X | na komendę |
| `/projekt` | kierownik | Etap 2: ścieżki użytkownika, ekrany ze stanami, 2-3 klikalne makiety HTML do wyboru (frontend-design, jeśli jest); po wyborze docs/projekt.md, makiety/wyglad.css, treści do dostarczenia, STAN. | po `/pomysl` z werdyktem „budować”, przed planem | L C X | na komendę |
| `/co-dalej` | kierownik | Etap projektu i następny krok w 3-5 linijkach, z docs/STAN.md. | „gdzie jesteśmy?”, po przerwie | L C X | na komendę |
| `/plan-budowy` | kierownik | Etap 3: z docs/pomysl.md układa 4-10 kroków pionowych (każdy z „Jak sprawdzisz”), krok 1 = szkielet wdrożony; po akceptacji docs/plan.md i STAN. | po `/pomysl` z werdyktem „budować” | L C X | na komendę |
| `/budowa` | kierownik | Etap 4: jeden krok planu na wywołanie (start tylko ze scalonego planu na `main`) - gałąź, test, kod, przegląd niezależnego recenzenta (krytyczne uwagi blokują PR), dowód, [x] w planie, STAN, PR do sprawdzenia. | po `/plan-budowy`, potem krok po kroku | L C X | na komendę |
| `/kontrola` | kierownik | Etap 5: niezależny przegląd (dowody, wszystkie testy, bezpieczeństwo, zgodność z projektem, dostępność i wydajność według poziomu, test całości dla Ciebie); poprawki jako nowe kroki planu; docs/kontrola.md. | wszystkie kroki budowy zrobione; nowa sesja na Opusie | L C X | na komendę |
| `/wdrozenie` | kierownik | Etap 6: wydanie wersji (znacznik, adres z dowodem, INSTRUKCJA i UTRZYMANIE, sprzątanie za zgodą); `podglad` = bez zmian. | po kontroli OK | L C X | na komendę |
| paczka strona statyczna | stack-strona-statyczna | Zasady dla strony HTML/JS na GitHub Pages: repo publiczne + prywatne, czynności dla laptopa, wersje plików, telefon, klucze, testy. | sama, gdy CLAUDE.md projektu ma `Paczka stacku: stack-strona-statyczna` | L C X | sama (wyjątek) |
| `szukanie-bledu` | jakosc | Przy błędzie: najpierw przyczyna, jedna zmiana naraz; po 3 nieudanych poprawkach stop i pytanie o podejście. | samo, przy każdym błędzie | L C X | globalnie, samo |
| `sprawdz-przed-gotowe` | jakosc | Zanim padnie „działa/gotowe”, commit lub PR: uruchomienie sprawdzenia i dowód w odpowiedzi. | samo, przed „gotowe” | L C X | globalnie, samo |
| `/work-smart` + hook | oszczedzanie | Dobór modelu, trybu i doradcy przy dużych zadaniach, szacunek kosztu. Hook podpowiada przy sygnałach i dużym kontekście. | uruchamia się samo przy dużych zadaniach (partie, wiele plików, transkrypcje, subagenci): proponuje wsad w jednym wywołaniu, osobną sesję, tańszy model tylko przy równie dobrym wyniku (jakość przed oszczędnością) | L C (bez `uruchom.ps1`) X | globalnie, samo |
| `/prompt` | prompty | Ocena i budowa promptu: 10 kryteriów albo pełny ROCKETS. Tryby popraw / zrób / oceń. | ważny prompt, prompt dla innego modelu | L C X | na komendę |
| toast Windows | powiadomienia | Powiadomienie na laptopie przy końcu pracy, pytaniu i zgodzie. | samo | L | tylko laptop |
| panel Postęp | panel-postepu | Panel z pracą w tle obok rozmowy, odświeżany przyciskiem. | długie zadania lokalne | L (aplikacja desktopowa) | tylko laptop |
| pasek kierownika | pasek-kierownika | Pasek nad polem wpisywania: w 1. linii ile % limitu 5h zużyła ta sesja; chipy: pasek kontekstu (pełny przy 400k = 40% okna 1M; żółty od 25%, pomarańczowy od 35%, czerwony od 40%), 5h i 7d (limity), cache (ile minut zostało; czas podaje Claude Code, odczyt po każdym kroku); przyciski Progress (etap z STAN.md, na końcu tabelka Postępu z pracą w tle), Tools, Explain (Haiku, słowa do nauki), End? (pyta, czy można od razu /clear, czy najpierw /end), /end (zapis stanu, świeci od 40%), /clear, Continue i Do it (zgoda, żeby Claude sam wykonał krok, o który prosi). Katalog i skrypt Postępu ma we własnym folderze (kopie), więc działa też w sesjach w chmurze. | zawsze widoczny; klikasz, zamiast wpisywać komendy | L, C (aplikacja desktopowa i claude.ai/code) | globalnie |

## Planowane (z FRAMEWORK-REKOMENDACJA.md)
- `stack-react-supabase`: paczka stacku ze startera (gotowa: `stack-strona-statyczna`).

## Archiwum (nie przenoszone)
zapasowa kopia narzędzi do chmury (`/kopia-narzedzi`, `kopia.py`, Action; od 07.12 w znaczniku git `zapas-kopia`, przywrócenie: `git checkout zapas-kopia -- <pliki>`), account-*, ccstarter, progress, progress-live, usage-explain, prompt-pro (scalony w `/prompt`), stary start/end (zastąpiony przez hook stanu i nowy `/end`), ntfy.
