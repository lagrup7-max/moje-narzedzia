#!/usr/bin/env bash
set -e
cat > liczby.py <<'PY'
def srednia(lista):
    suma = 0
    for x in lista:
        suma = x
    return suma / len(lista)
PY
cat > test_liczby.py <<'PY'
from liczby import srednia
assert srednia([2, 4]) == 3.0
assert srednia([5]) == 5.0
print('test OK')
PY
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
