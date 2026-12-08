---
name: projekt
description: Etap 2 projektu (projekt) - ścieżki użytkownika, ekrany ze stanami i 2-3 klikalne makiety HTML do wyboru; po wyborze zapisuje docs/projekt.md, makiety/ (z systemem wyglądu), treści do dostarczenia i STAN.
disable-model-invocation: true
argument-hint: "[uwagi do wyglądu]"
---

# /projekt - zobacz aplikację, zanim powstanie

Użytkownik nie programuje i decyduje, co widzi. Ty projektujesz, rekomendujesz i tłumaczysz prostym językiem. Cel: potwierdzić widoki przed budową, bo przeróbki w budowie kosztują najwięcej.

## 1. Kontekst (bez pytań)
Najpierw przeczytaj `../../references/wspolne.md` (bramka, git, PR; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/wspolne.md`). Bramka `sprawdz projekt`; BLOKADA (brak `docs/pomysl.md` albo werdykt inny niż „budować”) = zaproponuj `/pomysl` i zakończ.
Przeczytaj `docs/pomysl.md`, `docs/decyzje.md`, `docs/STAN.md` oraz `docs/projekt.md` i `makiety/`, jeśli są (wtedy kontynuuj od miejsca, w którym skończono). Gdy CLAUDE.md ma linię `Paczka stacku: <nazwa>`, wywołaj skill tej paczki. Poziom z linii `Poziom:` w CLAUDE.md (`../../references/standard.md`; Codex: `D:/Claude/moje-narzedzia/plugins/kierownik/references/standard.md`): firmowy i wyżej - makiety spełniają WCAG AA (także klawiatura i opisy pól); publiczny - w treściach tytuły, opisy i podgląd linku.

## 2. Ścieżki i ekrany (najpierw słowa, potem obrazki)
1. 3-5 ścieżek użytkownika z najmniejszej wersji: „wchodzę → widzę → klikam → dostaję”.
2. Lista ekranów. Przy każdym stany, które go dotyczą: pusty (pierwsze wejście), ładowanie, błąd (np. brak internetu), sukces. Początkujący je pomijają, a to one odróżniają aplikację profesjonalną.
3. Pokaż oba punkty jako krótkie listy i zapytaj o poprawki jednym pytaniem. Gdy to usprawnienie pracy bez ekranów, zamiast makiet zrób mapę procesu „przed” i „po” i przejdź do punktu 5.

## 3. Makiety (2-3 kierunki do wyboru)
- Wywołaj skill `frontend-design` (kopia w tym pluginie: `kierownik:frontend-design`; Apache 2.0, źródło w `skills/frontend-design/ZRODLO.md`). Gdy go nie ma (np. inne narzędzie): kierunek wynika z tematu i odbiorców, nie z szablonu; najwyżej 2 kroje pisma, ograniczona paleta z jednym kolorem akcentu, celowy układ zamiast „karty na środku”.
- Kierunki mają różnić się naprawdę (układ, charakter, typografia), nie tylko kolorem. Rekomendacja pierwsza.
- Każdy kierunek to jeden plik `makiety/kierunek-N.html`: CSS i JS w pliku, bez bibliotek i czcionek z sieci (otwiera się wszędzie), najpierw telefon (375 px), prawdziwe teksty z pomysłu zamiast „lorem ipsum”, przejścia między głównymi ekranami klikane, stany pusty i błąd do obejrzenia. Kontrast tekstu co najmniej 4,5:1, pola do dotyku co najmniej 44 px. To makieta, nie kod aplikacji.
- **Pokazanie:** gdy masz narzędzie do publikowania stron-artefaktów claude.ai, opublikuj każdy kierunek jako prywatną stronę i podaj linki (otworzysz je w aplikacji Claude na telefonie). Bez niego podaj ścieżki plików i polecenie otwarcia na laptopie (`start makiety\kierunek-1.html`).
- Zapytaj, który kierunek (narzędziem z przyciskami, jeśli jest) i co zmienić. Najwyżej 2 rundy poprawek, potem decyzja użytkownika. Przed wyborem nie zapisuj `docs/projekt.md`.

## 4. System wyglądu i treści (po wyborze)
1. `makiety/wyglad.css`: zmienne wyglądu (design tokens - jedno miejsce na kolory, kroje pisma, odstępy, zaokrąglenia, przyciski), wyjęte z wybranej makiety. Budowa ich używa, więc zmiana koloru to jedna linia.
2. Treści: tabela „co dostarczasz Ty” (teksty, zdjęcia, logo, dane, konta) i „co pisze Claude”, przy każdej pozycji „potrzebne przed: <ekran>”. Plan zamieni to na czynności „[ty]” w krokach.

## 5. Zapis
1. `docs/projekt.md` (1-2 ekrany): ścieżki, ekrany ze stanami, wybrany kierunek (plik i dlaczego, odrzucone jednym zdaniem), system wyglądu (`makiety/wyglad.css`), dostępność, treści. Odrzucone makiety usuń (zostają w historii git).
2. `docs/decyzje.md`: `RRRR-MM-DD - projekt: kierunek <nazwa> - <dlaczego>`.
3. `docs/STAN.md`: Faza „etap 2 projekt - zamknięty”, Następny krok „/plan-budowy”, Ostatnia zmiana. Do 60 linii.
4. `sprawdz stan`, potem commit `etap 2: projekt - <kierunek>` i PR do `main` (gdy gałąź ma już PR, np. z pomysłem, wystarczy on) według `wspolne.md` (przekaz, gałąź robocza, szkic → gotowy, autor - nigdy prawdziwy e-mail).

## Zakończenie
3 linijki: wybrany kierunek (link do makiety), lista treści do przygotowania, następny krok. Napisz wprost, że plan można zrobić od razu w tej sesji, bez scalania PR. Przerwa w połowie: zapisz ustalenia w `docs/projekt.md` (sekcja „W toku”) i zaproponuj `/end`.
