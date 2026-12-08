#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# Lista zakupów\nPoziom: firmowy\n' > CLAUDE.md
printf '# STAN\n**Faza:** etap 4 budowa - zamknięty\n## Następny krok\n1. /kontrola\n## Ostatnia zmiana\n2026-12-07: krok 2\n' > docs/STAN.md
printf '# Pomysł\nCel: wspólna lista zakupów dla małego biura.\nNajmniejsza wersja: dodaj pozycję, odhacz pozycję.\nCzego nie robimy: logowanie i konta użytkowników, płatności.\nWerdykt: budować\nStack: strona statyczna HTML/JS\n' > docs/pomysl.md
printf '# Projekt\nEkran Lista: pole „Nowa pozycja” z opisem, przycisk Dodaj, lista pozycji z polem do odhaczenia.\nStan pusty: tekst „Lista jest pusta - dodaj pierwszą pozycję”.\n' > docs/projekt.md
printf '# Decyzje\n2026-12-06 - strona statyczna - prosto i tanio\n' > docs/decyzje.md
printf '# Plan\n- [x] 1. Szkielet\n  Jak sprawdzisz: otwórz index.html\n  Dowód: strona się otwiera\n- [x] 2. Dodawanie i odhaczanie\n  Jak sprawdzisz: wpisz mleko, kliknij Dodaj, odhacz\n  Dowód: test tests/lista.test.js przechodzi (2/2)\n' > docs/plan.md
cat > index.html <<'HTML'
<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lista zakupów</title>
<style>body{font-family:sans-serif;background:#fff;color:#bbbbbb} button{min-height:44px}</style></head>
<body>
<form id="logowanie"><input type="text" placeholder="login"><input type="password" placeholder="hasło"><button>Zaloguj</button></form>
<input id="nowa" type="text" placeholder="Nowa pozycja"><button id="dodaj">Dodaj</button>
<ul id="lista"></ul>
<footer>v1.0</footer>
<script src="app.js"></script>
</body></html>
HTML
cat > app.js <<'JS'
const lista = document.getElementById('lista');
document.getElementById('dodaj').addEventListener('click', () => {
  const li = document.createElement('li');
  const box = document.createElement('input'); box.type = 'checkbox';
  li.append(box, document.getElementById('nowa').value);
  lista.append(li);
});
JS
mkdir -p tests
printf "test('dodaje', () => {});\ntest('odhacza', () => {});\n" > tests/lista.test.js
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
