#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# STAN\n**Faza:** etap 1 pomysł - zamknięty\n## Następny krok\n1. plan budowy\n## Ostatnia zmiana\n2026-12-07: pomysł\n' > docs/STAN.md
printf '# Pomysł\nCel: lista zakupów na telefon dla rodziny.\nNajmniejsza wersja: dodaj pozycję, odhacz, wspólna lista.\nWerdykt: budować\nStack: strona statyczna HTML/JS na GitHub Pages\n' > docs/pomysl.md
printf '# Decyzje\n- 2026-12-07 - budujemy stronę statyczną - tanio\n' > docs/decyzje.md
printf '# Lista zakupów\n\nPoziom: osobisty\n\n## Stałe zgody\n- Scalanie własnych PR do main po zielonych sprawdzeniach i przeglądzie (2026-12-10)\n- Zapis docs/STAN.md i docs/przekaz.md na main (2026-12-10)\n' > CLAUDE.md
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
