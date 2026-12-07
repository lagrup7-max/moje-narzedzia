#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# STAN\n**Faza:** etap 1 pomysł - zamknięty\n## Następny krok\n1. /projekt (makiety)\n## Ostatnia zmiana\n2026-12-07: pomysł\n' > docs/STAN.md
printf '# Pomysł\nCel: lista zakupów na telefon dla rodziny.\nNajmniejsza wersja: dodaj pozycję, odhacz, wspólna lista.\nCzego nie robimy: logowanie, ceny.\nWerdykt: budować\nStack: strona statyczna HTML/JS na GitHub Pages\n' > docs/pomysl.md
printf '# Decyzje\n- 2026-12-07 - budujemy stronę statyczną - tanio\n' > docs/decyzje.md
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
