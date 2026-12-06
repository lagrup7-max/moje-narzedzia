# KATALOG narzędzi

Jedna linia na narzędzie. **Gdzie:** L = laptop (Windows), C = chmura Anthropic, X = Codex/ChatGPT. **Zakres:** globalnie / projekt / na żądanie.

| Narzędzie | Plugin | Co robi | Kiedy użyć | Gdzie | Zakres |
|---|---|---|---|---|---|
| hook stanu (SessionStart) | rdzen | Przy starcie i po `/clear` wczytuje `docs/STAN.md` i `docs/przekaz.md` (limit długości). | samo | L C | globalnie i w projektach |
| `/przekaz` | rdzen | Zapisuje stan w połowie etapu do repo i commituje. | przerwa, zmiana urządzenia, przejście na Codex | L C X | na komendę |
| strażnik (PostToolUse) | rdzen | Przy zmianie skilla, hooka lub agenta poza tym repo każe zapytać, czy dopisać tutaj. | samo | L C | globalnie |
| `templates/STAN.md` | rdzen | Wzór pliku stanu (1 ekran). | nowy projekt | L C X | wzór |
| `/work-smart` + hook | oszczedzanie | Dobór modelu, trybu i doradcy przy dużych zadaniach, szacunek kosztu. Hook podpowiada przy sygnałach i dużym kontekście. | partie, wiele plików, subagenci | L C (bez `uruchom.ps1`) X | globalnie |
| `/prompt` | prompty | Ocena i budowa promptu: 10 kryteriów albo pełny ROCKETS. Tryby popraw / zrób / oceń. | ważny prompt, prompt dla innego modelu | L C X | na komendę |
| toast Windows | powiadomienia | Powiadomienie na laptopie przy końcu pracy, pytaniu i zgodzie. | samo | L | tylko laptop |
| panel Postęp | panel-postepu | Panel z pracą w tle obok rozmowy, odświeżany przyciskiem. | długie zadania lokalne | L (aplikacja desktopowa) | tylko laptop |

## Planowane (z FRAMEWORK-REKOMENDACJA.md)
- `kierownik`: etap 0 (przepytanie, ocena pomysłu, 2–3 stacki do wyboru, decyzje [ty]) i prowadzenie przez etapy.
- `jakosc`: systematic-debugging, verification-before-completion (zapożyczone z superpowers).
- `stack-react-supabase`: skille techniczne ze startera, dokładane po wyborze stacku.
- mod „Wyjaśnij”, pasek statusu (% kontekstu i limitu), synchronizacja skilli dla Codex (`~/.agents/skills`).

## Archiwum (nie przenoszone)
account-*, ccstarter, progress, progress-live, usage-explain, prompt-pro (scalony w `/prompt`), start/end (zastąpione przez hook stanu i `/przekaz`), ntfy.
