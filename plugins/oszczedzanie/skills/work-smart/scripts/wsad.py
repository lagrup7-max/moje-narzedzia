"""Skleja materiały jednej jednostki pracy w jeden plik wsadu dla agenta.

Uzycie:
  python -I wsad.py --units "kursy/0*_*" [--out-name _wsad.md] [--out-dir DIR]
                    [--include "*.md,*.txt,*.pdf,*.docx,*.pptx,*.json,*.csv,*.html"]
                    [--exclude "*.srt,NOTATKI.md,_wsad.md"] [--max-slow-zalacznik 40000]

Kazdy katalog pasujacy do --units to jedna jednostka. Pliki tekstowe wchodza w calosci (w kolejnosci sciezek),
PDF przez pdftotext, DOCX/PPTX przez odczyt XML (bez zaleznosci). Obrazy i binaria trafiaja tylko na liste
w naglowku. Skrypt jest idempotentny (nadpisuje wsad) i niczego nie usuwa.
"""
import argparse
import fnmatch
import glob
import html
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

TEXT_EXT = {".md", ".txt", ".json", ".csv", ".html", ".htm", ".xml", ".skill", ".canvas", ".js", ".css", ".php", ".sql", ".py"}
PDFTOTEXT = shutil.which("pdftotext") or next(
    (p for p in [r"C:\Program Files\Git\ucrt64\bin\pdftotext.exe", r"C:\Program Files\Git\mingw64\bin\pdftotext.exe"] if Path(p).exists()), None)


def slowa(t: str) -> int:
    return len(t.split())


def _xml_text(data: bytes) -> str:
    t = data.decode("utf-8", "replace")
    t = re.sub(r"</w:p>|</a:p>", "\n", t)
    t = re.sub(r"<[^>]+>", "", t)
    return html.unescape(t)


def tekst_pliku(p: Path):
    """Zwraca (tekst albo None, uwaga)."""
    ext = p.suffix.lower()
    try:
        if ext in TEXT_EXT or ext == "":
            raw = p.read_bytes()
            if b"\x00" in raw[:4000]:
                return None, "binarny"
            return raw.decode("utf-8", "replace"), ""
        if ext == ".pdf":
            if not PDFTOTEXT:
                return None, "brak pdftotext"
            r = subprocess.run([PDFTOTEXT, "-layout", "-enc", "UTF-8", str(p), "-"], capture_output=True, timeout=180)
            t = r.stdout.decode("utf-8", "replace")
            return (t, "") if slowa(t) > 20 else (None, "PDF bez warstwy tekstu (skan/obrazy)")
        if ext in (".docx", ".pptx"):
            with zipfile.ZipFile(p) as z:
                names = sorted(n for n in z.namelist() if re.match(r"word/document\.xml|ppt/slides/slide\d+\.xml", n))
                names.sort(key=lambda n: int(re.search(r"(\d+)", n).group(1)) if "slide" in n else 0)
                return "\n".join(_xml_text(z.read(n)) for n in names), ""
    except Exception as e:  # noqa: BLE001
        return None, f"blad odczytu: {e}"
    return None, "pominiety typ"


def zbierz(unit: Path, include, exclude):
    pliki = sorted(f for f in unit.rglob("*") if f.is_file())
    wybrane, pominiete = [], []
    for f in pliki:
        rel = f.relative_to(unit).as_posix()
        if any(fnmatch.fnmatch(f.name, e) or fnmatch.fnmatch(rel, e) for e in exclude):
            continue
        if any(fnmatch.fnmatch(f.name, i) for i in include):
            wybrane.append(f)
        else:
            pominiete.append((rel, "poza --include"))
    return wybrane, pominiete


def zbuduj(unit: Path, include, exclude, max_slow):
    wybrane, pominiete = zbierz(unit, include, exclude)
    czesci, razem = [], 0
    for f in wybrane:
        rel = f.relative_to(unit).as_posix()
        t, uwaga = tekst_pliku(f)
        if t is None:
            pominiete.append((rel, uwaga))
            continue
        t = t.strip()
        n = slowa(t)
        if "zalaczniki" in rel.lower() and n > max_slow:
            t = " ".join(t.split()[:max_slow]) + f"\n\n[... uciete: plik ma {n} slow, limit {max_slow} ...]"
            n = max_slow
        razem += n
        czesci.append(f"\n\n===== PLIK: {rel} ({n} slow) =====\n\n{t}")
    naglowek = [f"# WSAD: {unit.name}", "", f"Plikow w tresci: {len(czesci)} | slow: {razem}"]
    if pominiete:
        naglowek += ["", "Pominiete (tylko lista):"] + [f"- {r} — {u}" for r, u in pominiete]
    return "\n".join(naglowek) + "".join(czesci) + "\n", razem, len(czesci), pominiete


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--units", required=True, help="glob katalogow jednostek, np. kursy/0*_*")
    ap.add_argument("--out-name", default="_wsad.md")
    ap.add_argument("--out-dir", default=None, help="zapisz wsady tutaj (domyslnie w katalogu jednostki)")
    ap.add_argument("--include", default="*.md,*.txt,*.pdf,*.docx,*.pptx,*.json,*.csv,*.html,*.skill")
    ap.add_argument("--exclude", default="*.srt,NOTATKI.md,_wsad.md,*.part")
    ap.add_argument("--max-slow-zalacznik", type=int, default=40000)
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    inc = [x.strip() for x in a.include.split(",") if x.strip()]
    exc = [x.strip() for x in a.exclude.split(",") if x.strip()]
    units = [Path(u) for u in sorted(glob.glob(a.units)) if Path(u).is_dir()]
    if not units:
        sys.exit(f"Brak katalogow dla: {a.units}")
    for u in units:
        txt, n, k, pom = zbuduj(u, inc, exc, a.max_slow_zalacznik)
        out = (Path(a.out_dir) / f"{u.name}{a.out_name}") if a.out_dir else (u / a.out_name)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(txt, encoding="utf-8")
        print(f"{u.name}: {k} plikow, {n} slow, pominieto {len(pom)} -> {out}")


if __name__ == "__main__":
    main()
