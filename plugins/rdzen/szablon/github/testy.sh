#!/usr/bin/env bash
# Uruchamia testy, które znajdzie w repo (szablon moje-narzedzia, wywołuje go .github/workflows/kontrola.yml):
#  - package.json ze skryptem "test" -> npm test
#  - tests/test_*.py, tests/*_test.py, test_*.py -> pytest
#  - inaczej tests/*.mjs i tests/*.js -> node <plik> (wynik: kod wyjścia pliku)
# Plik importujący Playwright dostaje Playwright i przeglądarkę Chromium.
# Brak testów = sukces z widoczną notką (nowy projekt nie ma jeszcze kodu).
set -euo pipefail
shopt -s nullglob
PLAYWRIGHT=1.65.2

notka() { echo "$1"; if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$1" >> "$GITHUB_STEP_SUMMARY"; fi; }

pw_jesli_trzeba() {
  if grep -qs "playwright" "$@"; then
    npm install --no-save --no-audit --no-fund "playwright@$PLAYWRIGHT"
    npx playwright install --with-deps chromium
  fi
}

uruchomiono=0
bledy=0

if [ -f package.json ] && grep -q '"test"[[:space:]]*:' package.json; then
  if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi
  npm test || bledy=$((bledy + 1))
  uruchomiono=1
fi

py=(tests/test_*.py tests/*_test.py test_*.py)
if [ ${#py[@]} -gt 0 ]; then
  python -m pip install -q pytest
  if [ -f requirements.txt ]; then python -m pip install -q -r requirements.txt; fi
  python -m pytest -q || bledy=$((bledy + 1))
  uruchomiono=1
fi

if [ "$uruchomiono" -eq 0 ]; then
  js=(tests/*.mjs tests/*.js)
  if [ ${#js[@]} -gt 0 ]; then
    pw_jesli_trzeba "${js[@]}"
    for f in "${js[@]}"; do
      echo "== $f"
      if ! node "$f"; then notka "Nie przeszedł: $f"; bledy=$((bledy + 1)); fi
    done
    uruchomiono=1
  fi
fi

if [ "$uruchomiono" -eq 0 ]; then
  notka "Brak testów w repo - nic do uruchomienia (normalne przed pierwszym krokiem budowy)."
  exit 0
fi
if [ "$bledy" -gt 0 ]; then
  notka "Testy: $bledy nie przeszło."
  exit 1
fi
notka "Testy: wszystkie przeszły."
