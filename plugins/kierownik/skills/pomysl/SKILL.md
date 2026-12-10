---
name: pomysl
description: Etap 1 projektu (pomysł) - przepytuje o pomysł (pytanie po pytaniu z rekomendacją), dla projektów firmowych i publicznych robi brief z badaniem w sieci, ocenia czy budować, przedstawia 2-3 stacki, zapisuje docs/pomysl.md, decyzje i STAN.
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
- Poziom firmowy albo publiczny: po najmniejszej wersji zapytaj o **miarę sukcesu** (jedna liczba „po 30 dniach X” i jak ją zmierzyć), a gdy coś będzie sprzedawane - o cenę i kanał sprzedaży. Poziom osobisty: bez tych pytań.
- Pomiń pytanie, gdy odpowiedź już padła albo nie zmieni wyniku. Zwykle wystarcza 5-8 pytań (firmowy/publiczny: do 10).
- Zanim zarekomendujesz, gdzie aplikacja ma działać (hosting, strona, baza), sprawdź ograniczenia planu konta użytkownika i warunków z polecenia (np. darmowy GitHub publikuje Pages tylko z repo publicznego). Rekomendacja nie może zakładać czegoś, czego nie da się zrobić.
- Upublicznienie czegokolwiek (repo, dane, strona bez logowania) to osobne pytanie o zgodę, nie część wyboru stacku.
- Ostatnie pytanie etapu: **pakiet stałych zgód** na cały projekt (`../../references/wspolne.md` §5; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Jedno pytanie z listą i rekomendacją „tak na wszystko”. Pomiń je, gdy CLAUDE.md ma już sekcję „Stałe zgody”.

## 3. Czy budować (go/kill)
Sprawdź, czy wystarczy gotowe narzędzie (arkusz, Notion, gotowa aplikacja, automatyzacja bez kodu). Werdykt: **budować / gotowe narzędzie / odłożyć**, z 2-3 powodami. Gdy niepewne fakty (ceny, limity) - sprawdź w sieci, nie zgaduj. Decyzja należy do użytkownika.

**Brief (tylko firmowy/publiczny), przed werdyktem:**
1. **Badanie w sieci:** 3 alternatywy (gotowe narzędzia lub konkurencja) z linkiem, ceną i jedną wadą, plus znane pułapki takich projektów. Zleć je subagentowi Sonnet z wyszukiwarką (krótkie zadanie: pomysł, dla kogo, czego szukać, wynik w 10 linijkach). Bez subagenta (np. Codex) - zrób to sam. Bez dostępu do sieci - napisz „badanie nie zrobione: brak sieci” i zapytaj użytkownika, czy zna alternatywy.
2. **Tylko sprawdzone fakty:** link, cena i limit trafiają do briefu tylko wtedy, gdy zostały przeczytane w tej sesji. Nazwa narzędzia z pamięci bez źródła = oznacz „nie sprawdzone”. Nigdy nie wymyślaj adresów.
3. **Ryzyka prawne:** RODO (czyje dane), cookies, regulamin przy kontach lub sprzedaży - każde jednym zdaniem albo „nie dotyczy”.
4. **Koszt i nakład (szacunek, tak go nazwij):** koszt miesięczny i roczny utrzymania; ile kroków budowy, sesji i USD pracy Claude (punkt odniesienia: mała aplikacja z pilotażu ok. 5,5 USD, akceptowalne 7-9 USD).

## 4. Stack (tylko przy „budować”)
2-3 opcje, rekomendacja pierwsza. Dla każdej jednym zdaniem: plus, minus, koszt miesięczny, czy Claude w chmurze zbuduje i wdroży to bez laptopa. Preferuj proste i tanie w utrzymaniu. Nie zakładaj technologii z góry.

## 5. Zapis (po decyzjach użytkownika)
1. `docs/pomysl.md` (1-2 ekrany): cel, dla kogo, najmniejsza wersja, czego nie robimy, werdykt, wybrany stack i dlaczego, otwarte pytania. Firmowy/publiczny: dodatkowo sekcja „Brief” (miara sukcesu, alternatywy ze źródłami, ryzyka prawne, koszt i nakład) - nadal do 2 ekranów.
2. `docs/decyzje.md`: każda decyzja użytkownika jako `RRRR-MM-DD - decyzja - dlaczego`, najnowsze na górze.
3. `docs/STAN.md`: Cel, Faza „etap 1 pomysł - zamknięty”, Stack, Gdzie pracować, Następny krok „/projekt (makiety)” (albo „brak - gotowe narzędzie”), Ostatnia zmiana. Do 60 linii.
4. Do CLAUDE.md projektu dopisz linię `Poziom: <osobisty|firmowy|publiczny>` i sekcję `## Stałe zgody` z zaakceptowanymi punktami pakietu.
5. Gdy dla wybranego stacku jest paczka w katalogu moje-narzedzia (dziś: `stack-strona-statyczna` = strona HTML/JS na GitHub Pages), dopisz do CLAUDE.md projektu linię `Paczka stacku: <nazwa>`.
6. Commit `etap 1: <werdykt> - <stack>` według `wspolne.md` (przekaz, gałąź robocza, autor - nigdy prawdziwy e-mail).

## Zakończenie
3 linijki: werdykt, stack i poziom, następny krok. Napisz wprost, że projekt (makiety) można zrobić od razu w tej sesji, bez scalania PR. Przerwa w połowie przepytania: zapisz dotychczasowe ustalenia w `docs/pomysl.md` (sekcja „W toku”) i zaproponuj `/end`.
