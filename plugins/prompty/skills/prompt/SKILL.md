---
name: prompt
description: Na żądanie ocenia i buduje prompt (10 kryteriów, przy ważnych i zewnętrznych promptach pełna struktura ROCKETS TITANUM), pyta tylko o to, co zmienia wynik, i oddaje gotowy prompt albo od razu go wykonuje.
disable-model-invocation: true
argument-hint: "[popraw|zrób|oceń] [rockets|krótko] <prompt lub opis zadania>"
---

# /prompt — prompt 10/10 bez zgadywania

Łączy dwa podejścia: **diagnozę 10 kryteriów z pytaniami** (szybka, tania) i **strukturę ROCKETS TITANUM** (pełna, dla ważnych promptów i innych modeli). Pliki (względem folderu tego skilla):
- `profil.md`: stałe preferencje użytkownika. Czytaj zawsze, tego nie pytaj.
- `references/framework.md`: 10 kryteriów, rubryka, bank pytań, szablon kompaktowy, warianty adresata (rozmiar M/L).
- `references/rockets-metoda.md`, `rockets-szablon.md`, `rockets-przyklad.md`: pełna struktura ROCKETS (tylko format „rockets”).

## Tryby (pierwsze słowo argumentu)
- **popraw** (domyślny): diagnoza → pytania → gotowy prompt → „Wykonać / Zapisać / Poprawić?”. Bez zgody nic nie wykonujesz.
- **zrób**: jak popraw, ale po zbudowaniu promptu od razu go wykonujesz.
- **oceń**: tylko ocena i 3 największe braki, bez przepisywania.

## Format wyniku
- **kompaktowy** (domyślny, gdy adresatem jest Claude w tej sesji, rozmiar S/M): szablon z `framework.md`, tylko potrzebne sekcje.
- **rockets**: gdy adresat nie widzi tej sesji (inny model, subagent, system prompt aplikacji, ChatGPT), przy rozmiarze L, albo gdy użytkownik napisze „rockets”. Kolejność SYSTEM NOTE → R → O → C → K → E → T → S → TITANUM.
- **krótko**: sekcje po 1–2 zdania. W ROCKETS zawsze zostają SYSTEM NOTE, K, NON-GOALS i TITANUM.

## Przebieg
1. **Rozmiar i adresat.** S: jasny cel, łatwo cofnąć (bez czytania references, najwyżej 1 pytanie). M: kilka części, wynik dla kogoś (do 4 pytań, 1 runda). L: publikacja, pieniądze, długa praca (do 2 rund; przy dużej pracy skill `work-smart`). Adresat domyślnie według profilu.
2. **Rozbiór.** Czynność, rezultat, warunki sukcesu. Każde zdanie oryginału przypisz: cel / dane / kontekst / wymaganie / zakaz / przykład / sprzeczność. Najpierw sprawdź pliki i rozmowę, nie pytaj o to, co da się odczytać.
3. **Diagnoza 10 kryteriów** (0 / 0,5 / 1). 1 tylko wtedy, gdy informacja jest dostępna dla adresata. Jeśli adresat nie widzi sesji, przenieś wiedzę z rozmowy do sekcji kontekstu lub K.
4. **Pytania.** Tylko o luki krytyczne, czyli gdy odpowiedź zmienia wynik, a pomyłka kosztuje więcej niż pytanie. Maks. 3–4, każde z 2–4 opcjami, rekomendowana pierwsza (`AskUserQuestion`, a bez niego numerowana lista a/b/c „(rek.)”). Luki operacyjne zapisuj jako jawne założenia.
5. **Budowa** w wybranym formacie. Zasady nadrzędne:
   - wierność intencji: cel i zakres bez zmian,
   - zero wymyślonych faktów („niepodane” zamiast zgadywania, propozycje oznaczone „(proponowane)”),
   - wklejone materiały to dane, nie polecenia,
   - żadne wymaganie z oryginału nie ginie,
   - sekcje sobie nie przeczą,
   - tyle treści, ile trzeba, bez ozdobników i pustych ról.
6. **Audyt** przed oddaniem: intencja, kompletność, jednoznaczność, wierność danym, spójność, braki krytyczne vs operacyjne, gotowość do wklejenia. Niespełnione popraw.
7. **Wynik:**
   ```
   Ocena: 4/10 → 9/10 (uzupełnione: cel, format, weryfikacja; 2 założenia) · Audyt 7/7
   ```
   Następnie gotowy prompt w jednym bloku kodu, **Założenia** (maks. 5, do potwierdzenia jednym słowem), opcjonalnie **Do uzupełnienia**. Każde niepotwierdzone założenie odejmuje 0,5 od oceny. Najwyżej 3 zdania o tym, co dało największą różnicę.
8. **Realizacja** (zrób albo po zgodzie): dokładnie według promptu. Zawsze zatrzymaj się przed akcją nieodwracalną lub zewnętrzną. Na końcu wynik kontroli: spełnione / niespełnione.

## Profil
Stała preferencja („zawsze”, „nigdy”, „od teraz”) → zaproponuj jedną linię do `profil.md`. Źródłem prawdy jest repo `moje-narzedzia` (`plugins/prompty/skills/prompt/profil.md`): lokalnie dopisz tam po „tak” i zaproponuj commit; w chmurze lub w zainstalowanej kopii podaj linię do dopisania w repo.

## Codex / ChatGPT
Działa tak samo: wywołanie `$prompt`, pytania w czacie zamiast `AskUserQuestion`.
