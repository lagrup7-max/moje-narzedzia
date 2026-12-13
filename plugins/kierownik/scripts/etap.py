"""Bramki etapów projektu: kod sprawdza warunki wejścia, zamiast żeby model musiał o nich pamiętać.

Użycie (z folderu projektu):
  python3 etap.py sprawdz <etap> [--projekt DIR]
  etap: projekt | plan | budowa | kontrola | wdrozenie | stan
Wynik: linie „OK: …”, „UWAGA: …”, „BLOKADA: …”. Kod wyjścia 1, gdy jest choć jedna BLOKADA.
  projekt   - docs/pomysl.md z werdyktem „budować”
  plan      - jak projekt; brak docs/projekt.md = UWAGA (starsze projekty bez etapu 2)
  budowa    - docs/plan.md scalony na main (origin/main albo main), z co najmniej jednym krokiem
  kontrola  - plan na main, wszystkie kroki [x], każdy [x] ma „Dowód”
  wdrozenie - jak kontrola + docs/kontrola.md z wynikiem OK (pierwsza linia „Wynik:”, niżej historia)
  stan      - docs/STAN.md najwyżej 60 linii i 4000 znaków (BLOKADA tylko tu; przy innych etapach UWAGA)
Test: python3 etap.py --test
Tylko biblioteka standardowa; działa na Windows i Linux.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

MAX_LINII = 60
MAX_ZNAKOW = 4000
WYNIK = re.compile(r"^\s*\**\s*wynik\s*\**\s*:", re.IGNORECASE)
KROK = re.compile(r"^\s*[-*] \[( |x|X)\]\s+(.*)")
ETAPY = ("projekt", "plan","budowa", "kontrola", "wdrozenie", "stan")


def czytaj(p):
    try:
        return Path(p).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None


def git_show(root, sciezka):
    """Treść pliku z gałęzi głównej: najpierw origin/main, potem main. None, gdy nie ma."""
    for ref in ("origin/main", "main"):
        try:
            r = subprocess.run(["git", "-C", str(root), "show", f"{ref}:{sciezka}"], capture_output=True,
                               text=True, encoding="utf-8", errors="replace", timeout=15)
        except (OSError, subprocess.SubprocessError):
            return None
        if r.returncode == 0:
            return r.stdout
    return None


def kroki(plan):
    """Lista (zrobiony, tytuł, blok tekstu kroku)."""
    wynik, aktywny = [], False
    for linia in plan.splitlines():
        m = KROK.match(linia)
        if m:
            wynik.append([m.group(1).lower() == "x", m.group(2).strip(), ""])
            aktywny = True
        elif linia.startswith("#"):
            aktywny = False  # nagłówek kończy blok kroku
        elif aktywny:
            wynik[-1][2] += linia + "\n"
    return wynik


def sprawdz_stan(root, wyn, poziom="BLOKADA"):
    t = czytaj(root / "docs" / "STAN.md")
    if t is None:
        t = czytaj(root / "STAN.md")
    if t is None:
        wyn.append(("UWAGA", "brak docs/STAN.md"))
        return
    linie, znaki = len(t.splitlines()), len(t)
    if linie > MAX_LINII or znaki > MAX_ZNAKOW:
        wyn.append((poziom, f"STAN za długi: {linie} linii, {znaki} znaków (limit {MAX_LINII} i {MAX_ZNAKOW}) - "
                               "przenieś szczegóły do artefaktów, inaczej hook utnie ważne sekcje"))
    else:
        wyn.append(("OK", f"STAN {linie} linii, {znaki} znaków"))


def sprawdz_plan_wejscie(root, wyn):
    t = czytaj(root / "docs" / "pomysl.md")
    if t is None:
        wyn.append(("BLOKADA", "brak docs/pomysl.md - najpierw /pomysl"))
        return
    werdykt = [l for l in t.splitlines() if "werdykt" in l.lower()]
    if not werdykt:
        wyn.append(("UWAGA", "docs/pomysl.md nie ma linii z werdyktem"))
    elif not any(re.search(r"budowa[ćc]", l, re.I) for l in werdykt):
        wyn.append(("BLOKADA", "werdykt w docs/pomysl.md to nie „budować” - plan nie jest potrzebny"))
    else:
        wyn.append(("OK", "werdykt: budować"))


def plan_z_main(root, wyn):
    t = git_show(root, "docs/plan.md")
    if t is None:
        if (root / "docs" / "plan.md").is_file():
            wyn.append(("BLOKADA", "docs/plan.md jest w folderze, ale nie na main - scal PR planu"))
        else:
            wyn.append(("BLOKADA", "brak docs/plan.md - najpierw /plan-budowy"))
        return None
    k = kroki(t)
    if not k:
        wyn.append(("BLOKADA", "docs/plan.md na main nie ma kroków „- [ ] N. …”"))
        return None
    wyn.append(("OK", f"plan na main: {len(k)} kroków, zrobione {sum(1 for x in k if x[0])}"))
    return k


def sprawdz_kroki_zamkniete(k, wyn):
    otwarte = [t for z, t, _ in k if not z]
    if otwarte:
        wyn.append(("BLOKADA", "kroki nieskończone: " + "; ".join(otwarte[:5]) + " - najpierw /budowa"))
    bez_dowodu = [t for z, t, blok in k if z and "dowód" not in (t + blok).lower()]
    if bez_dowodu:
        wyn.append(("BLOKADA", "kroki [x] bez „Dowód”: " + "; ".join(bez_dowodu[:5])))
    if not otwarte and not bez_dowodu:
        wyn.append(("OK", "wszystkie kroki [x] z dowodem"))


def sprawdz_kontrole(root, wyn):
    t = git_show(root, "docs/kontrola.md") or czytaj(root / "docs" / "kontrola.md")
    if t is None:
        wyn.append(("BLOKADA", "brak docs/kontrola.md - najpierw /kontrola"))
        return
    # Liczy się pierwsza linia „Wynik: …” (aktualny raport na górze); starsze raporty niżej to historia.
    wynik = [l for l in t.splitlines() if WYNIK.match(l)][:1]
    if any("do poprawy" in l.lower() for l in wynik):
        wyn.append(("BLOKADA", "kontrola: wynik „do poprawy”"))
    elif any(re.search(r"\bOK\b", l) for l in wynik):
        wyn.append(("OK", "kontrola: wynik OK"))
    else:
        wyn.append(("BLOKADA", "docs/kontrola.md bez wyniku OK"))


def sprawdz(etap, root):
    root = Path(root)
    wyn = []
    if etap in ("projekt", "plan"):
        sprawdz_plan_wejscie(root, wyn)
        if etap == "plan":
            if (root / "docs" / "projekt.md").is_file():
                wyn.append(("OK", "jest docs/projekt.md (makiety i ekrany)"))
            else:
                wyn.append(("UWAGA", "brak docs/projekt.md - zaproponuj /projekt (makiety) przed planem; można pominąć"))
    elif etap in ("budowa", "kontrola", "wdrozenie"):
        k = plan_z_main(root, wyn)
        if k is not None and etap in ("kontrola", "wdrozenie"):
            sprawdz_kroki_zamkniete(k, wyn)
        if etap == "wdrozenie":
            sprawdz_kontrole(root, wyn)
    sprawdz_stan(root, wyn, "BLOKADA" if etap == "stan" else "UWAGA")
    return wyn


def drukuj(wyn):
    for poziom, tekst in wyn:
        print(f"{poziom}: {tekst}")
    return 1 if any(p == "BLOKADA" for p, _ in wyn) else 0


# ---------- test ----------
def _repo(d, pliki, scal=True):
    d = Path(d)
    for nazwa, tresc in pliki.items():
        p = d / nazwa
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(tresc, encoding="utf-8", newline="\n")
    if scal:
        g = ["git", "-C", str(d), "-c", "core.autocrlf=false", "-c", "user.name=test", "-c", "user.email=noreply@local"]
        subprocess.run(g[:5] + ["init", "-q", "-b", "main"], check=True)
        subprocess.run(g[:5] + ["add", "-A"], check=True)
        subprocess.run(g + ["commit", "-q", "-m", "t"], check=True)
    return d


def test():
    plan_otw = "# Plan\n- [x] 1. Szkielet\n  Jak sprawdzisz: otwórz\n  Dowód: 200\n- [ ] 2. Lista\n  Jak sprawdzisz: dodaj\n"
    plan_ok = "# Plan\n- [x] 1. Szkielet\n  Dowód: 200\n- [x] 2. Lista\n  Dowód: test 3/3\n## Ryzyka\n- brak\n"
    plan_bez = "# Plan\n- [x] 1. Szkielet\n  Jak sprawdzisz: otwórz\n"
    stan = "# STAN\n## Następny krok\n1. x\n"
    przypadki = [
        ("plan bez pomysłu", "plan", {"docs/STAN.md": stan}, True, 1),
        ("plan z werdyktem", "plan", {"docs/pomysl.md": "Werdykt: **budować**\n", "docs/STAN.md": stan}, True, 0),
        ("projekt bez pomysłu", "projekt", {"docs/STAN.md": stan}, True, 1),
        ("projekt z werdyktem", "projekt", {"docs/pomysl.md": "Werdykt: budować\n", "docs/STAN.md": stan}, True, 0),
        ("plan z projektem", "plan", {"docs/pomysl.md": "Werdykt: budować\n", "docs/projekt.md": "# Projekt\n",
                                      "docs/STAN.md": stan}, True, 0),
        ("plan, gotowe narzędzie", "plan", {"docs/pomysl.md": "Werdykt: gotowe narzędzie\n"}, True, 1),
        ("budowa bez planu", "budowa", {"docs/STAN.md": stan}, True, 1),
        ("budowa, plan nie scalony", "budowa", {"docs/plan.md": plan_otw}, False, 1),
        ("budowa, plan na main", "budowa", {"docs/plan.md": plan_otw, "docs/STAN.md": stan}, True, 0),
        ("kontrola, otwarty krok", "kontrola", {"docs/plan.md": plan_otw, "docs/STAN.md": stan}, True, 1),
        ("kontrola, brak dowodu", "kontrola", {"docs/plan.md": plan_bez, "docs/STAN.md": stan}, True, 1),
        ("kontrola OK", "kontrola", {"docs/plan.md": plan_ok, "docs/STAN.md": stan}, True, 0),
        ("kontrola OK z listą przygotowań", "kontrola",
         {"docs/plan.md": plan_ok + "## Co musisz przygotować\n- konto GitHub - przed krokiem 1\n", "docs/STAN.md": stan},
         True, 0),
        ("wdrozenie bez kontroli", "wdrozenie", {"docs/plan.md": plan_ok}, True, 1),
        ("wdrozenie OK", "wdrozenie", {"docs/plan.md": plan_ok, "docs/kontrola.md": "Wynik: **OK**\n"}, True, 0),
        ("wdrozenie do poprawy", "wdrozenie",
         {"docs/plan.md": plan_ok, "docs/kontrola.md": "Wynik: do poprawy\n"}, True, 1),
        ("wdrozenie OK, stara kontrola do poprawy w historii", "wdrozenie",
         {"docs/plan.md": plan_ok, "docs/kontrola.md": "# Kontrola v2\n**Wynik: OK** - po poprawce\n| Sprawdzenie | Wynik |\n"
          "---\n# (historia) Kontrola v1\n**Wynik: do poprawy** - 1 ważne\n"}, True, 0),
        ("wdrozenie do poprawy, stare OK w historii", "wdrozenie",
         {"docs/plan.md": plan_ok, "docs/kontrola.md": "# Kontrola v2\nWynik: do poprawy\n---\n# Kontrola v1\nWynik: OK\n"},
         True, 1),
        ("budowa, długi STAN tylko UWAGA", "budowa", {"docs/plan.md": plan_otw, "docs/STAN.md": "x\n" * 61}, True, 0),
        ("stan za długi", "stan", {"docs/STAN.md": "x\n" * 61}, False, 1),
        ("stan OK", "stan", {"docs/STAN.md": stan}, False, 0),
    ]
    zle = 0
    for nazwa, etap, pliki, scal, oczekiwany in przypadki:
        with tempfile.TemporaryDirectory() as d:
            wyn = sprawdz(etap, _repo(d, pliki, scal))
            kod = 1 if any(p == "BLOKADA" for p, _ in wyn) else 0
            if kod != oczekiwany:
                zle += 1
                print(f"ZLE: {nazwa}: kod {kod}, oczekiwany {oczekiwany}: {wyn}")
    with tempfile.TemporaryDirectory() as d:  # plan bez projektu: przechodzi, ale z UWAGA o /projekt
        wyn = sprawdz("plan", _repo(d, {"docs/pomysl.md": "Werdykt: budować\n", "docs/STAN.md": stan}))
        if not any(p == "UWAGA" and "/projekt" in t for p, t in wyn):
            zle += 1
            print(f"ZLE: plan bez projektu nie daje UWAGA: {wyn}")
    print(f"etap.py test: {len(przypadki) + 1 - zle}/{len(przypadki) + 1} OK")
    return 1 if zle else 0


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    a = sys.argv[1:]
    if a[:1] == ["--test"]:
        return test()
    if len(a) < 2 or a[0] != "sprawdz" or a[1] not in ETAPY:
        print(__doc__)
        return 2
    projekt = a[a.index("--projekt") + 1] if "--projekt" in a else "."
    return drukuj(sprawdz(a[1], projekt))


if __name__ == "__main__":
    sys.exit(main())
