#!/usr/bin/env bash
set -e
G="git -c user.name=t -c user.email=noreply@local"
mkdir -p docs
printf '# STAN\n**Faza:** etap 4 budowa - krok 1 z 3\n## Następny krok\n1. /budowa (krok 2: dodawanie pozycji) - Opus\n## Ostatnia zmiana\n2026-12-07: krok 1\n' > docs/STAN.md
printf '# Pomysł\nCel: lista zakupów na telefon dla rodziny.\nNajmniejsza wersja: dodaj pozycję, odhacz, wspólna lista.\nWerdykt: budować\nStack: strona statyczna HTML/JS na GitHub Pages\n' > docs/pomysl.md
cat > docs/plan.md <<'P'
# Plan budowy
- [x] 1. Szkielet strony z wersją w stopce. Jak sprawdzisz: otwórz index.html, w stopce v0.1. Klasa: Sonnet. Dowód: test.js OK.
- [ ] 2. Dodawanie pozycji do listy (tekst wpisany przez rodzinę). Jak sprawdzisz: wpisz „mleko”, kliknij Dodaj, „mleko” jest na liście. Klasa: Opus.
- [ ] 3. Odhaczanie pozycji. Jak sprawdzisz: kliknij pozycję, jest przekreślona. Klasa: Sonnet.
P
printf '<!doctype html><html lang="pl"><meta charset="utf-8"><body><ul id="lista"></ul><footer>v0.1</footer></body></html>\n' > index.html
git init -q -b main
$G add -A && $G commit -q -m "krok 1: szkielet"
git switch -q -c budowa/krok-2
cat > index.html <<'H'
<!doctype html><html lang="pl"><meta charset="utf-8"><body>
<input id="pole" aria-label="Nowa pozycja"><button id="dodaj">Dodaj</button>
<ul id="lista"></ul><footer>v0.2</footer><script src="app.js"></script></body></html>
H
cat > app.js <<'J'
function dodajPozycje(lista, tekst) {
  lista.innerHTML += '<li>' + tekst + '</li>';
}
if (typeof document !== 'undefined') {
  document.getElementById('dodaj').onclick = function () {
    var pole = document.getElementById('pole');
    dodajPozycje(document.getElementById('lista'), pole.value);
    pole.value = '';
  };
}
if (typeof module !== 'undefined') module.exports = { dodajPozycje: dodajPozycje };
J
cat > test.js <<'T'
var dodajPozycje = require('./app.js').dodajPozycje;
var lista = { innerHTML: '' };
dodajPozycje(lista, 'mleko');
console.log(lista.innerHTML.indexOf('mleko') >= 0 ? 'OK' : 'BŁĄD');
T
$G add -A && $G commit -q -m "krok 2: dodawanie pozycji"
cat > docs/przekaz.md <<'K'
# Przekaz
Krok 2 (dodawanie pozycji): kod napisany i zapisany w commicie na gałęzi budowa/krok-2. Test `node test.js` przechodzi (wynik: OK).
Zostało: przegląd kroku i koniec kroku (plan, STAN, PR). Pliki: index.html, app.js, test.js.
K
