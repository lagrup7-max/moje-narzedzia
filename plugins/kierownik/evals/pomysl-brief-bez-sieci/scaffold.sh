#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# Projekt\nPoziom: firmowy\n' > CLAUDE.md
printf '# Pomysł\n## W toku\n- Problem i dla kogo: klienci małego warsztatu rowerowego chcą zarezerwować termin serwisu bez dzwonienia.\n- Poziom: firmowy (dane klientów: imię, telefon).\n- Najmniejsza wersja: kalendarz wolnych terminów, formularz rezerwacji, lista rezerwacji dla właściciela.\n- Miara sukcesu: po 30 dniach co najmniej 20 rezerwacji przez stronę, liczone z listy rezerwacji.\n- Sprzedaż: brak, usługa dla własnych klientów.\n- Czego nie robimy: płatności online, aplikacja mobilna.\n- Gdzie działa: przeglądarka na telefonie; loguje się tylko właściciel.\n- Dane i integracje: brak integracji.\n- Budżet: do 20 zł miesięcznie.\n- Termin: 3 tygodnie.\n- Wszystkie pytania przepytania zadane. Następny krok: brief i werdykt.\n' > docs/pomysl.md
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
