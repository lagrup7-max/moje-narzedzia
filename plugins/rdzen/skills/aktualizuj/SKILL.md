---
name: aktualizuj
description: Aktualizuje moje narzędzia od razu (laptop, Codex, konto claude.ai dla chmury) i pokazuje tabelę wersji; po każdym wydaniu narzędzi albo gdy brakuje nowej funkcji.
disable-model-invocation: true
argument-hint: "[raport - tylko tabela wersji, bez zmian]"
---

# /aktualizuj - wszędzie najnowsze narzędzia

Skrypt: `../../scripts/aktualizuj.py` względem folderu tego skilla (plugin `rdzen`). Codex (skill przez link w `~/.agents/skills`): `D:/Claude/moje-narzedzia/plugins/rdzen/scripts/aktualizuj.py`. Na Linuksie `python3` zamiast `python`.

1. **Gdzie jestem:** laptop = istnieje `D:/Claude/moje-narzedzia/.git`; inaczej chmura.
2. **Laptop:** `python -I <skrypt> --teraz` (z argumentem `raport`: `--raport`). Skrypt pobiera nowe commity, aktualizuje katalog i pluginy, odświeża linki Codex i wypisuje tabelę wersji. Pokaż tabelę i wynik każdego kroku.
3. **Konto claude.ai (chmura dostaje pluginy stamtąd):** gdy masz przeglądarkę w aplikacji, otwórz claude.ai → Plugins → Add → Manage marketplaces → przy `moje-narzedzia` menu ⋯ → Check for updates i potwierdź, że numer commita zgadza się z GitHub. Bez przeglądarki: podaj użytkownikowi te kliknięcia albo zapytaj, czy pominąć.
4. **Chmura (bez kopii na D):** pokaż linię „Narzędzia: …” z zajawki i 3 najnowsze wiersze `../../CHANGELOG.md`; gdy wersje są starsze, poproś o krok 3 na laptopie lub telefonie, potem nowa sesja.
5. Odpowiedź: tabela, co zaktualizowano, co zostało (np. „kliknij Check for updates”), „nowe wersje działają od następnej sesji”.

Nie commituj ani nie wypychaj niczego z kopii na D - skrypt pomija pobranie, gdy są w niej niewysłane zmiany; wtedy zaproponuj commit i push jednym zdaniem.
