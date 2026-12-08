---
name: pomysl
description: Etap 1 projektu (pomysł) - przepytuje o pomysł (pytanie po pytaniu z rekomendacją), ocenia czy budować, przedstawia 2-3 stacki, zapisuje docs/pomysl.md, decyzje i STAN.
disable-model-invocation: true
argument-hint: "[pomysł w jednym zdaniu]"
---

# /pomysl - od pomysłu do decyzji „budujemy, w tym stacku”

Użytkownik nie programuje i decyduje. Ty analizujesz, rekomendujesz i tłumaczysz prostym językiem.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Przeczytaj, jeśli są: `docs/STAN.md`, `docs/decyzje.md`, `docs/pomysl.md` (gdy jest - kontynuuj od miejsca, w którym skończono). Pomysł z argumentu albo z opisu w CLAUDE.md.

## 2. Przepytanie (grill)
- Jedno pytanie naraz: wiadomość kończy się jednym pytaniem, bez dopisanych „napisz też…” ani drugiego pytania pobocznego. Do każdego dopisz „Moja rekomendacja: …” i krótko dlaczego. Pytania z opcjami zadawaj narzędziem z przyciskami, jeśli jest.
- Kolejność: problem i dla kogo → poziom jakości (osobisty / firmowy / publiczny według `../../references/standard.md`; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md` - wyjaśnij jednym zdaniem, co każdy dodaje i że wyższy kosztuje więcej) → najmniejsza użyteczna wersja (3-5 funkcji) → czego NIE robimy → gdzie działa (telefon, przeglądarka, komputer) i kto się loguje → dane i integracje → budżet (miesięczny koszt, czas) → termin.
- Pomiń pytanie, gdy odpowiedź już padła albo nie zmieni wyniku. Zwykle wystarcza 5-8 pytań.
- Zanim zarekomendujesz, gdzie aplikacja ma działać (hosting, strona, baza), sprawdź ograniczenia planu konta użytkownika i warunków z polecenia (np. darmowy GitHub publikuje Pages tylko z repo publicznego). Rekomendacja nie może zakładać czegoś, czego nie da się zrobić.
- Upublicznienie czegokolwiek (repo, dane, strona bez logowania) to osobne pytanie o zgodę, nie część wyboru stacku.

## 3. Czy budować (go/kill)
Sprawdź, czy wystarczy gotowe narzędzie (arkusz, Notion, gotowa aplikacja, automatyzacja bez kodu). Werdykt: **budować / gotowe narzędzie / odłożyć**, z 2-3 powodami. Gdy niepewne fakty (ceny, limity) - sprawdź w sieci, nie zgaduj. Decyzja należy do użytkownika.

## 4. Stack (tylko przy „budować”)
2-3 opcje, rekomendacja pierwsza. Dla każdej jednym zdaniem: plus, minus, koszt miesięczny, czy Claude w chmurze zbuduje i wdroży to bez laptopa. Preferuj proste i tanie w utrzymaniu. Nie zakładaj technologii z góry.

## 5. Zapis (po decyzjach użytkownika)
1. `docs/pomysl.md` (1-2 ekrany): cel, dla kogo, najmniejsza wersja, czego nie robimy, werdykt, wybrany stack i dlaczego, otwarte pytania.
2. `docs/decyzje.md`: każda decyzja użytkownika jako `RRRR-MM-DD - decyzja - dlaczego`, najnowsze na górze.
3. `docs/STAN.md`: Cel, Faza „etap 1 pomysł - zamknięty”, Stack, Gdzie pracować, Następny krok „/projekt (makiety)” (albo „brak - gotowe narzędzie”), Ostatnia zmiana. Do 60 linii.
4. Do CLAUDE.md projektu dopisz linię `Poziom: <osobisty|firmowy|publiczny>`.
5. Gdy dla wybranego stacku jest paczka w katalogu moje-narzedzia (dziś: `stack-strona-statyczna` = strona HTML/JS na GitHub Pages), dopisz do CLAUDE.md projektu linię `Paczka stacku: <nazwa>`.
6. Commit `etap 1: <werdykt> - <stack>` według `wspolne.md` (przekaz, gałąź robocza, autor - nigdy prawdziwy e-mail).

## Zakończenie
3 linijki: werdykt, stack i poziom, następny krok. Napisz wprost, że projekt (makiety) można zrobić od razu w tej sesji, bez scalania PR. Przerwa w połowie przepytania: zapisz dotychczasowe ustalenia w `docs/pomysl.md` (sekcja „W toku”) i zaproponuj `/end`.
