# Standard jakości projektu (poziomy)

Czytają go `/pomysl` (wybór poziomu), `/projekt`, `/plan-budowy`, `/budowa`, `/kontrola`, `/wdrozenie`. Poziom stoi w CLAUDE.md projektu jako linia `Poziom: osobisty|firmowy|publiczny` (jak `Paczka stacku`). Brak linii = **osobisty**. Każdy poziom zawiera wymagania poprzednich. Koszt rośnie tylko tam, gdzie wynik trafia do innych ludzi.

| Poziom | Dla kogo | Przykład |
|---|---|---|
| osobisty | tylko Ty (ewentualnie rodzina) | lista zakupów, notatnik |
| firmowy | zespół, klienci, dane innych osób | narzędzie dla firmy, formularz zamówień |
| publiczny | każdy w internecie | strona firmowa, aplikacja dla klientów |

## Osobisty (zawsze)
1. **Testy logiki:** każdy krok ma test albo skrypt, który odtwarza „Jak sprawdzisz”; wszystkie przechodzą przed PR.
2. **Zero sekretów w repo:** klucze i hasła tylko w zmiennych środowiskowych lub ustawieniach usługi; data wygaśnięcia klucza w STAN.
3. **Telefon:** działa i da się wygodnie klikać na ekranie 375 px (pola do dotyku co najmniej 44 px). Wysyłanie zdjęć i plików z telefonu sprawdzone na prawdziwym iPhonie (Safari), nie tylko w Chrome: Safari zmienia pliki inaczej (np. dopisuje do JPEG własny blok danych), więc testy w Chromium tego nie złapią.
4. **Błędy po ludzku:** komunikat po polsku mówi, co się stało i co zrobić; aplikacja nie pokazuje pustego ekranu ani błędu technicznego.
5. **Bezpieczne dane wejściowe:** tekst wpisany przez użytkownika nie trafia do strony jako kod (bez `innerHTML` z danymi); zapis nie gubi polskich znaków.
6. **Wersja widoczna** w aplikacji (np. stopka), znacznik git przy wydaniu - wiesz, co działa i jak wrócić.

## Firmowy (+ do osobistego)
7. **Dostępność WCAG AA:** kontrast tekstu co najmniej 4,5:1, obsługa klawiaturą, opisy pól i obrazków.
8. **RODO**, gdy są dane innych osób: tylko potrzebne dane, polityka prywatności, wiadomo, kto ma dostęp i jak usunąć dane na prośbę.
9. **Kopie danych:** automatyczna kopia (co najmniej raz w tygodniu) i sprawdzone odtworzenie, opisane w `docs/UTRZYMANIE.md`.
10. **Monitoring:** wiesz, gdy aplikacja przestała działać (np. darmowy test dostępności adresu z powiadomieniem).
11. **README techniczne:** jak uruchomić, przetestować i wdrożyć - żeby inna osoba albo sesja mogła przejąć projekt.

## Publiczny (+ do firmowego)
12. **Wydajność:** Lighthouse (pomiar szybkości strony od Google) co najmniej 90 na telefonie.
13. **SEO i udostępnianie:** tytuły i opisy stron, mapa strony, podgląd linku w komunikatorach (Open Graph).
14. **Prawo:** zgoda na każde cookie, które nie jest niezbędne do działania strony (także analityczne), zanim zostanie zapisane; regulamin przy sprzedaży lub kontach.
15. **Testy całych ścieżek** w przeglądarce (np. Playwright) uruchamiane automatycznie przy PR.
16. **Plan awaryjny:** co robisz, gdy hosting padnie albo dane znikną (kto, co, w jakim czasie), w `docs/UTRZYMANIE.md`.

## Jak stosować
- **/plan-budowy:** wymagania poziomu, których nie spełni sam kod (kopie, monitoring, polityka prywatności), stają się krokami planu albo częścią kroków.
- **/budowa:** zasady 1-6 zawsze; zasady wyższego poziomu w krokach, których dotyczą.
- **/kontrola:** sprawdza wszystkie zasady poziomu; brak = znalezisko (ważne, przy zasadach 2, 5 i 8 krytyczne).
- **/wdrozenie:** wydanie tylko z kontrolą OK dla poziomu projektu i z listą `bezpieczenstwo-wdrozenia.md`. Własny serwer (VPS): punkty B tej listy, a pliki od użytkowników w chmurze: punkty D stają się krokami w `/plan-budowy`.
- Wyjątek od zasady wymaga decyzji użytkownika w `docs/decyzje.md` („pomijamy X, bo Y”).
