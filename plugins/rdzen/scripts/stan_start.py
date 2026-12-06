"""Hook SessionStart: wczytuje do kontekstu krótki stan projektu, bez udziału modelu.

Szuka docs/STAN.md (nowy układ) albo STAN.md w katalogu głównym (stary układ) oraz docs/przekaz.md.
Limit długości chroni kontekst: dłuższy STAN jest ucinany z informacją, gdzie leży pełny plik.
Brak plików = brak wyjścia. Każdy błąd = brak wyjścia (hook nigdy nie blokuje startu).
Test: python stan_start.py --test <katalog_projektu>
"""
import json
import os
import sys
from pathlib import Path

MAX_LINII_STAN = 60
MAX_ZNAKOW_STAN = 4000
MAX_ZNAKOW_PRZEKAZ = 3000


def utnij(tekst, max_linii, max_znakow, sciezka):
    linie = tekst.splitlines()
    wynik = "\n".join(linie[:max_linii])
    if len(wynik) > max_znakow:
        wynik = wynik[:max_znakow]
    if len(wynik) < len(tekst.strip()):
        wynik += f"\n[… skrócono; pełny plik: {sciezka}]"
    return wynik


def zbuduj(katalog):
    root = Path(katalog)
    czesci = []
    for kandydat in (root / "docs" / "STAN.md", root / "STAN.md"):
        if kandydat.is_file():
            t = kandydat.read_text(encoding="utf-8", errors="replace")
            czesci.append(f"## Stan projektu ({kandydat.relative_to(root).as_posix()})\n"
                          + utnij(t, MAX_LINII_STAN, MAX_ZNAKOW_STAN, kandydat.relative_to(root).as_posix()))
            break
    przekaz = root / "docs" / "przekaz.md"
    if przekaz.is_file():
        t = przekaz.read_text(encoding="utf-8", errors="replace")
        czesci.append("## Przekaz z poprzedniej sesji (docs/przekaz.md)\n"
                      + utnij(t, 200, MAX_ZNAKOW_PRZEKAZ, "docs/przekaz.md"))
    if not czesci:
        return ""
    czesci.append("Zasada: kontynuuj od „Następny krok”. Po zakończeniu etapu zaktualizuj docs/STAN.md, "
                  "usuń docs/przekaz.md (jeśli był) i zrób commit. Przerwa = /end. "
                  "Jeśli użytkownik pisze ogólnie (np. „działamy dalej”, „cześć”), zacznij od zajawki prostym językiem: "
                  "na jakim etapie jesteśmy, co zrobiono ostatnio, decyzje do podjęcia przez użytkownika, proponowany następny krok "
                  "i jedno pytanie „ruszamy?”. Bez nazw komend, chyba że użytkownik musi coś wpisać.")
    return "\n\n".join(czesci)


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    if len(sys.argv) >= 3 and sys.argv[1] == "--test":
        print(zbuduj(sys.argv[2]) or "(brak STAN.md i przekazu)")
        return
    try:
        dane = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    except Exception:
        dane = {}
    katalog = os.environ.get("CLAUDE_PROJECT_DIR") or dane.get("cwd") or os.getcwd()
    try:
        tekst = zbuduj(katalog)
    except Exception:
        return
    if tekst:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart",
                                                 "additionalContext": tekst}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
