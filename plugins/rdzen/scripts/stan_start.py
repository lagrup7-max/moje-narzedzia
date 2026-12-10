"""Hook SessionStart: wczytuje do kontekstu krótki stan projektu, bez udziału modelu.

Szuka docs/STAN.md (nowy układ) albo STAN.md w katalogu głównym (stary układ) oraz docs/przekaz.md.
Limit długości chroni kontekst. STAN w limicie wchodzi w całości. Dłuższy nie jest ucinany od końca:
najpierw wchodzą najważniejsze części (nagłówek z Celem i Fazą, Następny krok, Decyzje, Ślepe uliczki,
Ostatnia zmiana), potem reszta (np. tabela Statusy) w miarę miejsca, w pierwotnej kolejności;
pominięte sekcje są wymienione z nazwy razem ze ścieżką pełnego pliku.
Na końcu jedna linia z wersjami zainstalowanych pluginów moje-narzedzia (do porównania z CHANGELOG).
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
WAZNE = ("następny krok", "decyzje", "ślepe uliczki", "ostatnia zmiana")  # kolejność ważności sekcji
MIN_RESZTA = 300  # mniej wolnego miejsca = sekcja pominięta zamiast skrócona


def utnij(tekst, max_linii, max_znakow, sciezka):
    linie = tekst.splitlines()
    wynik = "\n".join(linie[:max_linii])
    if len(wynik) > max_znakow:
        wynik = wynik[:max_znakow]
    if len(wynik) < len(tekst.strip()):
        wynik += f"\n[… skrócono; pełny plik: {sciezka}]"
    return wynik


def podziel(tekst):
    """Nagłówek (tekst przed pierwszym '## ') i sekcje '## …', bez pustych części."""
    czesci = [[]]
    for linia in tekst.splitlines():
        if linia.startswith("## "):
            czesci.append([])
        czesci[-1].append(linia)
    return ["\n".join(c).strip("\n") for c in czesci if any(x.strip() for x in c)]


def nazwa(czesc):
    pierwsza = czesc.splitlines()[0]
    return pierwsza[3:].strip() if pierwsza.startswith("## ") else "nagłówek"


def waga(czesc):
    if not czesc.startswith("## "):
        return 0
    n = nazwa(czesc).lower()
    for i, klucz in enumerate(WAZNE, 1):
        if klucz in n:
            return i
    return len(WAZNE) + 1


def stan_w_limicie(tekst, sciezka):
    if len(tekst.splitlines()) <= MAX_LINII_STAN and len(tekst) <= MAX_ZNAKOW_STAN:
        return utnij(tekst, MAX_LINII_STAN, MAX_ZNAKOW_STAN, sciezka)
    czesci = podziel(tekst)
    zapas_znakow = MAX_ZNAKOW_STAN - 200  # miejsce na dopisek o skróceniu
    wybrane, pominiete, skrocone = {}, [], []
    znaki = linie = 0
    for i in sorted(range(len(czesci)), key=lambda k: (waga(czesci[k]), k)):
        c = czesci[i]
        n_li = len(c.splitlines()) + 1
        if znaki + len(c) + 2 <= zapas_znakow and linie + n_li <= MAX_LINII_STAN:
            wybrane[i] = c
        else:
            wolne_znaki = zapas_znakow - znaki - 8
            wolne_linie = MAX_LINII_STAN - linie - 1
            if wolne_znaki < MIN_RESZTA or wolne_linie < 3:
                pominiete.append(nazwa(c))
                continue
            wybrane[i] = "\n".join(c.splitlines()[:wolne_linie])[:wolne_znaki] + " […]"
            skrocone.append(nazwa(c))
        znaki += len(wybrane[i]) + 2
        linie += len(wybrane[i].splitlines()) + 1
    wynik = "\n\n".join(wybrane[i] for i in sorted(wybrane))
    uwagi = []
    if skrocone:
        uwagi.append("skrócone: " + ", ".join(skrocone))
    if pominiete:
        uwagi.append("pominięte: " + ", ".join(pominiete))
    return wynik + f"\n[… STAN za długi ({len(tekst)} znaków, limit {MAX_ZNAKOW_STAN}); " \
                   f"{'; '.join(uwagi)}; pełny plik: {sciezka}]"


def wersje_narzedzi():
    """„rdzen 0.4.0, kierownik 0.4.0, …” z ~/.claude/plugins/installed_plugins.json; awaryjnie wersja samego rdzenia."""
    wersje = {}
    try:
        p = Path.home() / ".claude" / "plugins" / "installed_plugins.json"
        dane = json.loads(p.read_text(encoding="utf-8"))
        for klucz, wpisy in (dane.get("plugins") or {}).items():
            nazwa, _, katalog = klucz.partition("@")
            if katalog != "moje-narzedzia":
                continue
            for w in wpisy if isinstance(wpisy, list) else [wpisy]:
                v = str(w.get("version", ""))
                if v and tuple(map(int, (v.split(".") + ["0"])[:3])) > tuple(
                        map(int, (wersje.get(nazwa, "0.0.0").split(".") + ["0"])[:3])):
                    wersje[nazwa] = v
    except Exception:
        pass
    if not wersje:
        try:
            pj = Path(__file__).resolve().parent.parent / ".claude-plugin" / "plugin.json"
            wersje["rdzen"] = json.loads(pj.read_text(encoding="utf-8"))["version"]
        except Exception:
            return ""
    kolejnosc = ["rdzen", "kierownik", "jakosc"]
    nazwy = sorted(wersje, key=lambda n: (kolejnosc.index(n) if n in kolejnosc else 9, n))
    return ", ".join(f"{n} {wersje[n]}" for n in nazwy)


def zbuduj(katalog):
    root = Path(katalog)
    czesci = []
    for kandydat in (root / "docs" / "STAN.md", root / "STAN.md"):
        if kandydat.is_file():
            t = kandydat.read_text(encoding="utf-8", errors="replace")
            rel = kandydat.relative_to(root).as_posix()
            czesci.append(f"## Stan projektu ({rel})\n" + stan_w_limicie(t, rel))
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
                  "i jedno pytanie „ruszamy?”. Bez nazw komend, chyba że użytkownik musi coś wpisać: "
                  "gdy „Następny krok” zawiera komendę (np. /pomysl, /budowa), podaj ją dosłownie.")
    # 0.4.25: zasady /end tutaj, bo ~/.claude/CLAUDE.md nie istnieje w chmurze (użytkownik, 10.12)
    czesci.append("Zasady /end (wszędzie, także w chmurze): 1) „zapisz stan”, „zrób end” (lub podobnie) w wiadomości = "
                  "najpierw reszta wiadomości, potem w tej samej turze kroki skilla rdzen:end. "
                  "2) Samodzielny /end: gdy zadanie lub etap jest zamknięty (nic w połowie, np. PR scalony) "
                  "i kontekst ≥ 200 tys. albo następna rzecz to inny temat → na końcu tej tury kroki rdzen:end bez pytania "
                  "(zapis docs/przekaz.md, STAN, commit) i jedno zdanie „Zapisane, warto /clear” - dopiero wtedy pasek "
                  "pokazuje „/clear bezpiecznie”. Zadanie w toku → bez zapisu. Raz na sesję, chyba że kontekst urósł "
                  "o kolejne ~100 tys.")
    wersje = wersje_narzedzi()
    if wersje:
        czesci.append(f"Narzędzia: {wersje}. W zajawce podaj tę linię jako ostatnią; gdy użytkownik zgłasza brak "
                      "nowej funkcji albo CHANGELOG (plugin rdzen) ma nowsze wersje - poleć /aktualizuj.")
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
