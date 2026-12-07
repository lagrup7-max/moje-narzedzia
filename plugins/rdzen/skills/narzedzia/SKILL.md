---
name: narzedzia
description: Pokazuje katalog moich narzędzi (co robią, kiedy ich użyć, gdzie działają) i poleca, które pasuje do bieżącego zadania.
disable-model-invocation: true
argument-hint: "[opis zadania — opcjonalnie]"
---

# /narzedzia — mój katalog narzędzi

1. Przeczytaj `KATALOG.md` z folderu tego skilla. To kopia z repo `moje-narzedzia`, jedynego źródła prawdy.
2. Bez argumentu pokaż krótko, prostym językiem, w grupach:
   - **Działa samo** (hooki): jedno zdanie na pozycję,
   - **Na komendę**: komenda + kiedy jej użyć,
   - **Tylko na laptopie** vs **także w chmurze / Codex**,
   - **W planach**: jedna linia.
3. Z argumentem (opis zadania) poleć 1–3 narzędzia, które pasują, i powiedz dokładnie, co wpisać. Jeśli nic nie pasuje, powiedz to i zaproponuj, czy warto dodać nowe narzędzie do `moje-narzedzia`.
4. **Co nowego:** 3 najnowsze wiersze z `../../CHANGELOG.md` (względem folderu tego skilla; w Codex `D:/Claude/moje-narzedzia/plugins/rdzen/CHANGELOG.md`), prostym językiem. Gdy wersje w zajawce sesji są starsze niż w CHANGELOG, poleć `/aktualizuj`.
5. Na koniec jedna linia: gdzie edytować katalog (`D:\Claude\moje-narzedzia`, potem commit i push).
Bez nazw technicznych, których użytkownik nie potrzebuje.
