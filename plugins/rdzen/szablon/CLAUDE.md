# {{NAZWA}}

{{OPIS}}

Rozmowa po polsku, zwięźle, prostym językiem (użytkownik nie programuje). Decyzje podejmuje użytkownik: Claude rekomenduje i tłumaczy.

## Pamięć projektu
- Stan: `docs/STAN.md` (jeden ekran) wczytuje się sam przy starcie i po `/clear`. Przerwa w połowie etapu: `/end` (zapis `docs/przekaz.md` + STAN + commit).
- Decyzje użytkownika z datą: `docs/decyzje.md`.
- Koniec etapu: zaktualizuj `docs/STAN.md`, usuń `docs/przekaz.md` (jeśli był), commit.

## Narzędzia
- Laptop: pluginy z `moje-narzedzia`. Chmura: kopia w `.claude/skills/` i `.claude/narzedzia/` (wygenerowana, nie edytuj — zmiany tylko w repo moje-narzedzia).
- Gałęzie: praca w chmurze na gałęzi roboczej + PR; push na `main` tylko po pytaniu. Jedyny wyjątek: automatyczny commit kopii narzędzi (tylko pliki kopii, push tylko gdy na gałęzi nie ma Twoich niewysłanych commitów).
