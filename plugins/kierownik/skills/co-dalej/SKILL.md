---
name: co-dalej
description: Mówi w 3-5 linijkach, na którym etapie jest projekt (pomysł, projekt, plan, budowa, kontrola, wydanie, rozwój) i jaki jest następny krok, na podstawie docs/STAN.md.
disable-model-invocation: true
---

# /co-dalej - gdzie jesteśmy i co teraz

Etapy (numer do odpowiedzi, z 7): **1 pomysł** (`/pomysl`) → **2 projekt** (`/projekt`, makiety do wyboru) → **3 plan** (`/plan-budowy`) → **4 budowa** (`/budowa`, krok po kroku) → **5 kontrola** (`/kontrola`, nowa sesja na Opusie) → **6 wydanie** (`/wdrozenie`) → **7 rozwój** (zmiany po wydaniu).
Etap rozpoznawaj po nazwie w polu Faza, nie po numerze: starsze STAN mają dawną numerację (etap 0 = pomysł, 2 = plan, 3 = budowa, 4 = kontrola, 5 = wdrożenie).

1. Przeczytaj tylko `docs/STAN.md` i `docs/przekaz.md` (jeśli jest). Nie czytaj kodu ani historii.
2. Brak STAN.md albo Faza pusta → etap 1: zaproponuj `/pomysl`.
3. Odpowiedz w 3-5 linijkach, prostym językiem:
   - Etap: <nazwa> (<numer z listy wyżej> z 7)
   - Zrobione ostatnio: <1 zdanie>
   - Czeka na Twoją decyzję: <lista albo „nic”>
   - Następny krok: <jedna czynność; komenda, jeśli trzeba ją wpisać; model, gdy STAN go podaje - np. „/budowa (krok 3) - nowa sesja na Sonnecie”>
4. Gdy STAN przeczy przekazowi albo jest nieaktualny (np. „Ostatnia zmiana” starsza niż ostatni commit) - powiedz to jednym zdaniem i zaproponuj poprawkę. Niczego nie zmieniaj bez zgody.
