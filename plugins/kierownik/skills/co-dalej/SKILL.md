---
name: co-dalej
description: Mówi w 3-5 linijkach, na którym etapie jest projekt (pomysł, plan, budowa, kontrola, wdrożenie) i jaki jest następny krok, na podstawie docs/STAN.md.
disable-model-invocation: true
---

# /co-dalej - gdzie jesteśmy i co teraz

Etapy: **0 pomysł** (`/pomysl`) → **plan** → **budowa** → **kontrola** → **wdrożenie** → utrzymanie.

1. Przeczytaj tylko `docs/STAN.md` i `docs/przekaz.md` (jeśli jest). Nie czytaj kodu ani historii.
2. Brak STAN.md albo Faza pusta → etap 0: zaproponuj `/pomysl`.
3. Odpowiedz w 3-5 linijkach, prostym językiem:
   - Etap: <nazwa> (<n> z 5)
   - Zrobione ostatnio: <1 zdanie>
   - Czeka na Twoją decyzję: <lista albo „nic”>
   - Następny krok: <jedna czynność; komenda, jeśli trzeba ją wpisać>
4. Gdy STAN przeczy przekazowi albo jest nieaktualny (np. „Ostatnia zmiana” starsza niż ostatni commit) - powiedz to jednym zdaniem i zaproponuj poprawkę. Niczego nie zmieniaj bez zgody.
