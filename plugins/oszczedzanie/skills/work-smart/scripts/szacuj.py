"""Szacuje zuzycie tokenow dla wariantow pracy agentami (Minimalny / Optymalny / Ekstra).

Uzycie:
  python -I szacuj.py --units "kursy/0*_*" [--include ...] [--exclude ...] [--rownolegle 10]
                      [--minimalny "haiku"] [--optymalny "sonnet"] [--ekstra "opus"]
                      [--synteza-slow 0] [--synteza-model opus]

--minimalny/--optymalny/--ekstra: model wykonawcy w danym wariancie (opus|sonnet|haiku).
--synteza-slow: jesli jest etap scalania (jeden agent czyta wyniki wszystkich jednostek), podaj szacowana liczbe slow wejscia.
Parametry z kalibracja.json: kopia w repo D:/Claude/moje-narzedzia (gdy jest), inaczej ../kalibracja.json. Wynik: tabela + liczby do pytania uzytkownika. Wartosci przyblizone.
"""
import argparse
import glob
import importlib.util
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("wsad", HERE / "wsad.py")
wsad = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wsad)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--units", required=True)
    ap.add_argument("--include", default="*.md,*.txt,*.pdf,*.docx,*.pptx,*.json,*.csv,*.html,*.skill")
    ap.add_argument("--exclude", default="*.srt,NOTATKI.md,_wsad.md,*.part")
    ap.add_argument("--rownolegle", type=int, default=10)
    ap.add_argument("--minimalny", default="haiku")
    ap.add_argument("--optymalny", default="sonnet")
    ap.add_argument("--ekstra", default="opus")
    ap.add_argument("--synteza-slow", type=int, default=0)
    ap.add_argument("--synteza-model", default="opus")
    ap.add_argument("--szybko", action="store_true", help="licz tylko pliki tekstowe (bez PDF/DOCX)")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    repo = Path("D:/Claude/moje-narzedzia/plugins/oszczedzanie/skills/work-smart/kalibracja.json")
    plik = repo if repo.is_file() else HERE.parent / "kalibracja.json"
    k = json.loads(plik.read_text(encoding="utf-8"))
    tps, mb, mw, wy = k["tokeny_na_slowo"], k["mnoznik_bez_wsadu"], k["mnoznik_z_wsadem"], k["tokeny_wyjscia_na_jednostke"]
    okno, waga, minj = k["okno_5h_opus_tokeny"], k["waga_modelu"], k["minuty_na_jednostke"]

    inc = [x.strip() for x in a.include.split(",") if x.strip()]
    if a.szybko:
        inc = [i for i in inc if not i.endswith((".pdf", ".docx", ".pptx"))]
    exc = [x.strip() for x in a.exclude.split(",") if x.strip()]
    units = [Path(u) for u in sorted(glob.glob(a.units)) if Path(u).is_dir()]
    if not units:
        sys.exit(f"Brak katalogow dla: {a.units}")
    rozm = []
    for u in units:
        _, n, _, _ = wsad.zbuduj(u, inc, exc, 40000)
        rozm.append((u.name, n))
    slowa = [n for _, n in rozm]
    tot = sum(slowa)
    print(f"Jednostek: {len(units)} | slow razem: {tot:,} | srednio: {tot // len(units):,} | max: {max(slowa):,} ({max(rozm, key=lambda x: x[1])[0]})")

    warianty = [
        ("Minimalny", a.minimalny, mw),
        ("Optymalny", a.optymalny, mw),
        ("Ekstra", a.ekstra, mb),
    ]
    print(f"\nRownolegle: {a.rownolegle} | okno 5 h ~ {okno:,} tok. Opus-ekwiwalentu (z kalibracji)\n")
    print(f"{'Wariant':10} {'model':7} {'wsad':5} {'tokeny':>12} {'Opus-ekw.':>12} {'okna 5h':>8} {'jedn./okno':>10} {'czas':>8}")
    for nazwa, model, mn in warianty:
        tok = sum(n * tps * mn + wy for n in slowa)
        if a.synteza_slow:
            tok_s = a.synteza_slow * tps * (mw if nazwa != "Ekstra" else mb) + wy * 3
            syn_model = a.synteza_model if nazwa != "Minimalny" else a.optymalny
        else:
            tok_s, syn_model = 0, None
        ekw = tok * waga.get(model, 1) + (tok_s * waga.get(syn_model, 1) if syn_model else 0)
        okna = ekw / okno
        na_jedn = (tok / len(units)) * waga.get(model, 1)
        jedn_okno = okno / na_jedn if na_jedn else 0
        czas = len(units) / a.rownolegle * minj.get(model, 2)
        jedn_txt = "wszystkie" if jedn_okno >= len(units) else f"~{jedn_okno:,.0f}"
        print(f"{nazwa:10} {model:7} {'tak' if mn == mw else 'nie':5} {tok + tok_s:>12,.0f} {ekw:>12,.0f} {okna:>8.1f} {jedn_txt:>10} {czas:>6.0f} min")
    print("\nUwagi: 'Opus-ekw.' przelicza tokeny wg wag modeli z kalibracji (przyblizone)."
          "\n'jedn./okno' = ile jednostek zmiesci sie w jednym pustym oknie 5 h; przy N agentach naraz limit przyjdzie"
          "\npo ok. (jedn./okno / N) turach. Czas = czysta praca agentow, bez przerw na reset i orkiestracje (realnie 1,5-3x dluzej).")


if __name__ == "__main__":
    main()
