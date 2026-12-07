---
name: work-smart
description: Mądra, oszczędna praca przy zadaniach L/XL — zanim ruszysz, sprawdź prostszą drogę, dobierz tryb, model, effort i doradcę, oszacuj koszt i zapytaj, gdzie to robić; potem próbka, kontrola, raport. Użyj przy źródłach ≥ 10 tys. słów, ≥ 10 plikach, partii ≥ 5 jednostek, pracy w tle, przed każdym subagentem lub claude -p, gdy grozi limit, albo na /work-smart ($work-smart w Codex). Nie używaj przy S/M.
---

# /work-smart — najlepszy wynik bez marnowania tokenów

Rdzeń zasad (klasy S/M/L/XL, progi) jest w tabeli poniżej. Ścieżki `<skill>/…` oznaczają folder tego skilla (podany jako „Base directory”). Ten skill uruchamiasz tylko przy L/XL. Szczegóły wykonania (polecenia skryptów, tryby, wznawianie, kalibracja) są w `<skill>/references/wykonanie.md` — czytaj je dopiero w kroku 5.

| Klasa | Sygnały | Co robić |
|---|---|---|
| S / M | pytanie, kilka plików lub kroków, źródła < 10 tys. słów | od razu, bez skilla |
| L | źródła ≥ 10 tys. słów, ≥ 10 plików, długa praca autonomiczna, każdy subagent lub `claude -p` | kroki 1–4, karta z pytaniem „gdzie i czym” |
| XL | partia ≥ 5 jednostek z pracą modelu, praca w tle, ryzyko wyczerpania limitu | kroki 1–4, warianty i „gdzie” w jednym oknie |

Lekcje: 46 notatek zrobionych 10× Opus naraz zużyło ~9,5 mln tokenów (Opus do pracy odtwórczej, czytanie kawałkami, długie raporty). Jeden subagent Sonnet na 22 tys. słów transkrypcji zużył ~170 tys. tokenów: 34% to sam start (~62 tys. narzutu), 36% to źródła czytane w 10 kawałkach. Jedno wywołanie z gotowym wsadem jest ~4× tańsze przy tej samej jakości.

## 1. Klasa i szacunek
- Jednostki w katalogach: `python -I <skill>/scripts/szacuj.py --units "<glob>"`. Jedno duże zadanie: słowa × 1,8 = tokeny wejścia.
- Limit: `mcp__ccd_session_mgmt__get_usage` (5 h i tygodniowy). Bez tego narzędzia pomiń i napisz „limit nieznany”.

## 2. Prościej? (zastosuj każde „tak”)
1. Czy krok potrzebuje modelu? Wyciąganie, liczenie, łączenie, konwersje, transkrypcję (Whisper) i indeksy robi skrypt, za darmo.
2. Czy model musi szukać? Jeśli wiadomo, co ma przeczytać, złóż wsad skryptem (`wsad.py`). Każda tura agenta wysyła cały kontekst od nowa.
3. Czy wystarczy jedno wywołanie bez narzędzi? Instrukcja zadaniowa + wsad, jedna odpowiedź (`wywolaj.py`). To domyślny wybór, gdy wsad ≤ ~120 tys. słów, a wynik mieści się w jednej odpowiedzi.
4. Czy potrzebne jest całe środowisko? Subagent dziedziczy ~60 tys. narzutu. `claude -p --safe-mode --tools ""` z krótką instrukcją zadaniową ma ~4,5–15 tys.
5. Czy wsad da się zmniejszyć bez utraty treści (metadane .srt, stopki, duplikaty)? Czy wynik może być krótszy (wyjście jest ~5× droższe od wejścia)? Czy trzeba to robić teraz, czy wystarczy na żądanie? **Skracanie treści tylko proponujesz — decyduje użytkownik.**
6. Gdzie uruchomić? Długie partie w skrypcie terminalowym albo w świeżej sesji, nie w rozmowie z długą historią.
7. Jakie jest kryterium „gotowe” i jak je tanio sprawdzić (testy, liczby, schemat, losowe próbki)?

## 3. Plan
- **Jakość przed oszczędnością** (decyzja użytkownika 07.12.2026, nadrzędna): domyślnie Opus · medium. Tańszy model tylko wtedy, gdy wynik będzie równie dobry i da się go tanio sprawdzić - nigdy na siłę dla tokenów. W razie wątpliwości Opus. Tabela niżej mówi, gdzie tańszy model *wolno* rozważyć, nie gdzie trzeba.
- Role (np. wyciąg → notatki → scalenie → kontrola), dla każdej model i effort:

| Praca | Model · effort |
|---|---|
| Mechaniczna: wyciąganie, klasyfikacja, format, porównanie list | Haiku · low (wsad ≤ ~45 tys. słów; powyżej 100 tys. tokenów promptu stawka ×5) |
| Streszczenie do szablonu, notatki, kod wg jasnej specyfikacji | Sonnet · medium |
| Dłuższe rozumowanie, wiele źródeł, debugowanie | Sonnet · high |
| Synteza, niejednoznaczne oceny, architektura, kontrola jakości, tekst „na zewnątrz” | Opus · medium/high |

  Tańszy model dostaje tylko pracę, której wynik da się tanio sprawdzić i będzie równie dobry. Role krytyczne (scalanie, QA) w wariancie optymalnym zostają na Opusie. Ceny: Sonnet ≈ 0,5× Opus, Haiku ≈ 0,025× Opus.
- Tryb: jedno wywołanie (`wywolaj.py`) > skrypt w terminalu (`uruchom.ps1`, > ~20 jednostek) > subagenci `Agent` (≤ ~20, tylko gdy potrzebne są narzędzia).
- Doradca: Haiku → Sonnet, Sonnet → Opus, Opus bez doradcy (skrypty ustawiają to same, `--doradca auto`). Doradca czyta cały kontekst wykonawcy, więc przy prostej, mechanicznej pracy daj `--doradca brak`. Haiku jako subagent `Agent` dostałby doradcę Opus (ustawienie globalne), więc Haiku uruchamiaj przez `claude -p`.
- Effort sesji: domyślnie medium. Sesja nie zmieni sama swojego effortu ani modelu — gdy zadanie potrzebuje wyższego, napisz to w karcie („zalecany effort: high — zmień w menu przed startem”).

## 4. Karta + pytanie
```
/work-smart · L: notatki z 3 h transkrypcji (23 tys. słów)
Prościej: skrypt składa wsad, jedno wywołanie bez narzędzi zamiast agenta (~4× taniej)
Rekomendacja: Sonnet 5.5 · medium, doradca Opus, wynik sprawdza Opus
Effort tej sesji: medium wystarczy (albo: zalecany high — zmień w menu)
Szacunek: ~150 tys. tokenów (ok. 4% okna 5 h) · na Opusie ~300 tys. (8%)
```
Zadaj pytanie przez `AskUserQuestion`; jeśli nie masz tego narzędzia, zapytaj w czacie z numerowanymi opcjami. Do odpowiedzi niczego nie uruchamiaj.
- **L — „Gdzie i czym?”**: (a) rekomendacja w tej sesji — zalecana, gdy zadanie zależy od rozmowy; (b) rekomendacja w nowej sesji — zalecana, gdy zadanie jest samodzielne, a rozmowa długa; (c) ta sesja na obecnym modelu.
- **XL — dwa pytania w jednym oknie**: wariant (Minimalny / Optymalny (zalecany) / Ekstra = Opus wszędzie; przy każdym tokeny, liczba okien 5 h i po ilu minutach skończy się limit) + gdzie (ta sesja / nowa sesja).
- „Rekomendacja w tej sesji” = ta sesja planuje i sprawdza, a pracę robi `claude -p` (domyślnie) albo subagent `Agent` z `model` i `effort`. „Nowa sesja” = `start_session` z modelem; odpowiedź użytkownika na to pytanie jest zgodą wymaganą przez CLAUDE.md. Tylko w Claude — w Codex pomiń tę opcję.

## 5. Start
Przeczytaj `references/wykonanie.md`. Przy XL najpierw próbka 2–3 jednostek; wynik sprawdza Opus (ta sesja), potem reszta. Gdy praca przekroczy limit 5 h, zapisz stan i zaplanuj wznowienie według globalnego CLAUDE.md.

## 6. Eskalacja (najwyżej 2 rundy)
Poprawka na tym samym modelu (1×) → doradca → wyższy model przejmuje → pytanie do użytkownika. Twarde sygnały: ten sam krok nie wyszedł 2×, sprzeczne źródła, decyzja poza zleceniem, działanie nieodwracalne, kontrola nie przeszła. Po 2 nieudanych kontrolach jednostka Haiku przechodzi do Sonneta z doradcą Opusem (nie: Haiku + doradca Opus — taka porada kosztuje mniej więcej tyle, co cała praca Sonneta).

## 7. Raport
- Jedna linia: „Wykonał Sonnet 5.5 · medium · doradca 1× · kontrola 3/3 OK”. Gdy wynik pochodzi z tańszego modelu, zawsze napisz, kto wykonał i czy wynik sprawdzono. Zmiana na tańszy model nie wymaga zgody, tylko tej informacji - i tylko przy wyniku równie dobrym jak na Opusie.
- Szacunek vs wynik; pomiar dopisz do kalibracji (sekcja `pomiary`): na laptopie `D:/Claude/moje-narzedzia/plugins/oszczedzanie/skills/work-smart/kalibracja.json` (źródło w repo; kopia w folderze skilla znika przy aktualizacji pluginu), gdy tego pliku nie ma - `<skill>/kalibracja.json` i napisz, że pomiar nie trafi do repo.
- Przy niepewnym wyniku zaproponuj „Powtórz na Opusie”. Jeśli Haiku radził się więcej niż 2×, przy podobnych zadaniach rekomenduj Sonneta.
- Gdy użytkownik nadpisze wybór („tu zawsze najwyższy model”), obowiązuje to do końca zadania; zapis w CLAUDE.md projektu tylko na jego prośbę.

## Na czym nie oszczędzać
Kontrola jakości przy syntezie i tekstach „na zewnątrz”, czytanie pliku przed edycją, pytanie przy niejasności grożącej przeróbką, potwierdzenia bezpieczeństwa.

## Tryb Codex ($work-smart)
Brak doradcy, wyboru modelu subagentów, `get_usage`, hooka i `start_session`. Działa: klasyfikacja według rdzenia, krok 2, wsad (`wsad.py`), `wywolaj.py` (gdy `claude` jest w PATH) i pytanie w czacie zamiast `AskUserQuestion`.
