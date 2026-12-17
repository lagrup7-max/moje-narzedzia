# {{NAZWA}}

{{OPIS}}

Rozmowa po polsku, zwięźle, prostym językiem (użytkownik nie programuje). Decyzje podejmuje użytkownik: Claude rekomenduje i tłumaczy.

## Pamięć projektu
- Stan: `docs/STAN.md` (jeden ekran) wczytuje się sam przy starcie i po `/clear`. `/end` (zapis `docs/przekaz.md` + STAN + commit): na przerwę w połowie etapu, na „zapisz stan” w wiadomości i sam po zamkniętym zadaniu przy kontekście ≥ 200 tys. (wtedy pasek pokaże „/clear bezpiecznie”).
- Decyzje użytkownika z datą: `docs/decyzje.md`.
- Koniec etapu: zaktualizuj `docs/STAN.md`, usuń `docs/przekaz.md` (jeśli był), commit.

## Narzędzia
- Pluginy z `moje-narzedzia`: na laptopie instalowane lokalnie, w chmurze dodane na koncie claude.ai (Plugins). Zmiany narzędzi tylko w repo moje-narzedzia.
- Gałęzie: praca w chmurze na gałęzi roboczej + PR; push na `main` tylko po pytaniu albo w zakresie „Stałych zgód”. Wyjątek (stała zgoda): `/end` i koniec etapu mogą commitować na `main` same pliki `docs/STAN.md` i `docs/przekaz.md` (także usunięcie przekazu), żeby nowa sesja je widziała.
- Za darmo: sprawdzenia GitHub Actions tylko przy PR (raz przed scaleniem), testy najpierw w sesji; nowe workflow bez `push` (2000 darmowych minut/mies. w repo prywatnym).

## Stałe zgody
Zgody dane raz na cały projekt (pakiet z `/pomysl`). Czynność z tej listy Claude robi bez pytania i pokazuje wynik. Pytania tylko o to, co zmienia efekt.
- (uzupełnia `/pomysl`)
