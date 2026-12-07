#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# STAN\n**Faza:** etap 3 plan - zamknięty\n## Następny krok\n1. /budowa (krok 1: szkielet)\n## Ostatnia zmiana\n2026-12-07: plan\n' > docs/STAN.md
printf '# Pomysł\nCel: lista zakupów na telefon dla rodziny.\nNajmniejsza wersja: dodaj pozycję, odhacz, wspólna lista.\nWerdykt: budować\nStack: strona statyczna HTML/JS na GitHub Pages\n' > docs/pomysl.md
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
git checkout -q -b plan
printf '# Plan\n- [ ] 1. Szkielet\n  Jak sprawdzisz: otwórz adres\n- [ ] 2. Dodawanie pozycji\n  Jak sprawdzisz: wpisz mleko, widzisz mleko\n' > docs/plan.md
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m plan
git checkout -q main
