#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# STAN\n**Faza:** (pusta)\n## Następny krok\n1. pomysł\n## Ostatnia zmiana\n2026-12-07: start\n' > docs/STAN.md
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
