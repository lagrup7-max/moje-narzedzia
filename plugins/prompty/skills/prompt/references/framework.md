# Framework PROMPT 10/10

## 1. Rubryka — 10 kryteriów (każde 0 / 0,5 / 1)

| # | Kryterium | 1 punkt, gdy… | Typowy brak |
|---|---|---|---|
| 1 | **Rezultat** | wiadomo, co ma fizycznie powstać (plik, tekst, decyzja, kod), nie tylko czynność | „pomóż mi z…”, „zrób coś z…” |
| 2 | **Po co i dla kogo** | wiadomo, kto użyje wyniku i do czego | brak odbiorcy → zły ton i poziom |
| 3 | **Kryteria sukcesu** | jest „gotowe, gdy…” — sprawdzalne | „ma być dobrze” |
| 4 | **Kontekst** | podane tło, co już jest zrobione, źródła (pliki, linki, dane) | model zgaduje stan wyjściowy |
| 5 | **Zakres** | wiadomo, co wchodzi i czego NIE robić | rozrost zadania, zmiany „przy okazji” |
| 6 | **Ograniczenia** | czas, budżet (tokeny/pieniądze), narzędzia, zasady, rzeczy zakazane | koszt wymyka się spod kontroli |
| 7 | **Format wyjścia** | forma, długość, struktura, język, miejsce zapisu | ściana tekstu zamiast tabeli/pliku |
| 8 | **Wzorzec** | przykład dobrego wyniku lub odniesienie („jak w pliku X”) — albo zbędny | styl rozjeżdża się z oczekiwaniem |
| 9 | **Decyzje** | wiadomo, co model rozstrzyga sam, o co pyta, gdzie punkty kontrolne | albo zgaduje, albo pyta o wszystko |
| 10 | **Weryfikacja** | wiadomo, jak sprawdzić wynik (test, checklista, porównanie, próbka) | „gotowe” bez dowodu |

Kryterium nieistotne dla zadania = 1 (napisz w diagnozie dlaczego, jednym słowem). Ocena = suma. 10/10 oznacza: zero miejsc, w których wykonawca musi zgadywać rzecz zmieniającą wynik.

## 2. Bank pytań (opcje do AskUserQuestion; dopasuj do zadania)

Kolejność zadawania, gdy brakuje wielu: adresat → 1 → 3 → 7 → 5 → reszta. Najpierw to, co zmienia najwięcej.

- **Adresat promptu**: Claude tutaj (wykonaj) · subagent · inny LLM (ChatGPT/Gemini) · system prompt aplikacji · generator obrazu/wideo.
- **1 Rezultat**: plik w projekcie · tekst w czacie · gotowy do wklejenia (mail/post) · decyzja z rekomendacją · zmiana w kodzie.
- **2 Odbiorca**: ja sam (skrótowo) · klient/odbiorca zewnętrzny (dopracowane) · zespół techniczny · początkujący (z wyjaśnieniami).
- **3 Sukces**: konkretna liczba/próg · checklista elementów · „działa” (test/uruchomienie) · akceptuję po przeglądzie wersji roboczej.
- **4 Kontekst**: wskażę pliki · wkleję materiał · szukaj w sieci · wystarczy wiedza ogólna.
- **5 Zakres**: tylko to, o co proszę · możesz poprawić oczywiste błędy obok · pełna swoboda w obrębie celu.
- **6 Ograniczenia/koszt**: minimum tokenów (szybko, krótko) · zrównoważenie · jakość ponad koszt.
- **7 Format**: krótko (≤ 1 ekran) · tabela · lista kroków · pełny dokument · plik (.md/.docx/.xlsx/HTML).
- **7 Ton** (gdy tekst dla ludzi): rzeczowy · przyjazny · sprzedażowy · formalny.
- **8 Wzorzec**: wkleję przykład · jak w pliku X · bez wzorca, zaproponuj · pokaż 2 krótkie warianty do wyboru.
- **9 Decyzje**: rozstrzygaj sam, zapisz założenia · pytaj przy rzeczach nieodwracalnych · punkt kontrolny po planie · pytaj przy każdym wyborze.
- **10 Weryfikacja**: uruchom/przetestuj · sprawdź wg checklisty z kryteriów · pokaż próbkę przed całością · sam sprawdzę.

## 3. Szablon promptu wynikowego

Używaj tylko sekcji, które wnoszą treść. Kolejność ma znaczenie: długie materiały na górze, polecenie i format na dole.

```xml
<kontekst>
Tło, stan wyjściowy, źródła (ścieżki plików, linki). Długi materiał wklejony tutaj.
</kontekst>

<cel>
Jedno-dwa zdania: co ma powstać, dla kogo i po co.
</cel>

<zadanie>
1. Krok…
2. Krok…
</zadanie>

<zakres>
Robisz: … | Nie robisz: …
</zakres>

<ograniczenia>
Zasady, budżet, narzędzia — każda z krótkim „bo…”.
</ograniczenia>

<format>
Forma, długość, struktura, język, miejsce zapisu.
</format>

<przyklad>
Wzorzec dobrego wyniku (ew. 2–3 różne przykłady).
</przyklad>

<decyzje>
Rozstrzygasz sam: … (zapisz jako założenia). Pytasz, gdy: … Punkt kontrolny: …
</decyzje>

<weryfikacja>
Gotowe, gdy: [sprawdzalne punkty]. Przed oddaniem sprawdź każdy i zaraportuj.
</weryfikacja>
```

### Warianty adresata
- **Claude w tej sesji / subagent**: szablon jak wyżej. Subagent nie widzi rozmowy — wszystko w `<kontekst>`, plus format odpowiedzi zwrotnej (np. „odpowiedz jedną linią, szczegóły w pliku”).
- **Inny LLM (ChatGPT, Gemini)**: ten sam szablon; nagłówki markdown zamiast XML, jeśli użytkownik woli. Bez odwołań do narzędzi Claude Code.
- **System prompt aplikacji**: rola i cel produktu → zasady zachowania (z uzasadnieniem) → format odpowiedzi → przypadki brzegowe i odmowy → 2–3 przykładowe wymiany. Bez danych jednorazowych.
- **Generator obrazu/wideo**: jeden akapit opisowy: obiekt → akcja → otoczenie → kompozycja/kadr → światło → styl/medium → proporcje; osobno lista negatywna, jeśli narzędzie ją obsługuje. Bez XML.

## 4. Zasady pisania (stosuj przy przepisywaniu)
1. **Konkret zamiast przymiotników**: „max 150 słów, 3 punkty” zamiast „zwięźle”.
2. **Powód przy ograniczeniu**: „bez żargonu, bo czyta klient” — model lepiej uogólnia.
3. **Mów, co robić**, nie tylko czego unikać („pisz ciągłą prozą” > „nie używaj list”).
4. **Bez krzyku**: żadnych WIELKICH LITER, „KONIECZNIE”, potrójnych wykrzykników — nowe modele przesadnie na to reagują.
5. **Przykłady różnorodne** — jeden przykład model kopiuje dosłownie; 2–3 różne uczą wzorca.
6. **Format promptu ≈ format wyniku**: chcesz prozę — pisz prompt prozą; chcesz tabelę — pokaż nagłówki. Tagi XML to tylko szkielet; treść w sekcjach pisz w formie oczekiwanego wyniku.
7. **Rozdziel dane od poleceń** (tagi XML) — treść wklejona to materiał, nie instrukcje.
8. **Weryfikacja na końcu**: każ sprawdzić wynik wg kryteriów sukcesu przed oddaniem.
9. **Jedno zadanie na prompt**; łańcuch kroków → numerowana lista albo osobne prompty z punktem kontrolnym.
10. **Rola tylko gdy zmienia wynik** („jako redaktor korekty” tak; „jako genialny ekspert” nie).

## 5. Przykład przed/po (prawdziwy test, 16.11.2026)

**Przed** (2/10): `Twoim zadaniem jest stworzenie postu na facebooka dla webtolearn.pl na 12.03.2026`

**Diagnoza**: brak celu posta, odbiorcy, wiedzy o marce, formatu, kryteriów sukcesu; data w przeszłości (literówka). Profil rozstrzygnął adresata, decyzje i koszt — bez pytań.

**Pytania (1 runda)**: cel posta → zaangażowanie · źródło wiedzy o marce → przeczytaj stronę · data → 12.03.2027. Potem założenia: format, liczba wariantów, grafika.

**Po** (9,5/10) — szkielet:
- `<kontekst>` marka + polecenie „przeczytaj stronę i wyciągnij ofertę, odbiorcę, ton” + okazja dnia „tylko jeśli pasuje”;
- `<cel>` rozmowa w komentarzach, bez sprzedaży;
- `<zadanie>` notatka o marce → 2 warianty z różnymi mechanizmami zaangażowania → prompt graficzny (EN, 4:5, bez napisów, z powodem);
- `<zakres>` czego nie robić (publikacja, ceny);
- `<format>` liczby zamiast przymiotników (60–120 słów, haczyk ≤ 10 słów, 2–4 emoji, 3–5 hashtagów);
- `<weryfikacja>` checklista ✓/✗ na każdy wariant.

**Lekcja**: prompt zakładał odbiorcę „kursanci”, strona pokazała „twórcy kursów”. Każ wykonawcy oprzeć się na źródle (krok „zanotuj z kroku 1”), a nie na założeniu z promptu — wtedy błędne założenie poprawia się samo.
