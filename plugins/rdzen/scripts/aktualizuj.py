"""Hook SessionStart (tylko laptop): pilnuje, żeby narzędzia były aktualne bez pamiętania o poleceniach.

1. Jeśli istnieje lokalna kopia repo (MOJE_NARZEDZIA lub D:/Claude/moje-narzedzia):
   - są niewysłane zmiany -> przypomnienie w kontekście (commit + push), bez pobierania,
   - czysto -> `git pull --ff-only` (Codex czyta tę kopię, więc od razu ma nowe skille).
2. Gdy pobranie przyniosło nowe commity albo kopia jest przed instalacją, w tle (bez czekania)
   uruchamia `claude plugin marketplace update moje-narzedzia` i `claude plugin update` dla pluginów,
   żeby kolejna sesja miała nowe wersje. Najczęściej raz na 30 min.
W chmurze kopii nie ma -> nic nie robi (tam pluginy instalują się świeżo z GitHub przy każdej sesji).
Każdy błąd = brak wyjścia.

Ręcznie (komenda /aktualizuj):
  --raport  tylko tabela wersji: GitHub (origin/main) / kopia na D / zainstalowane; nic nie zmienia poza `git fetch`
  --teraz   od razu, bez limitu 30 min: pull, aktualizacja katalogu i pluginów (czeka na koniec), linki Codex, raport
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(os.environ.get("MOJE_NARZEDZIA", "D:/Claude/moje-narzedzia"))
ZNACZNIK = Path.home() / ".claude" / "hooks" / "moje_narzedzia_aktualizacja.json"
CO_ILE_S = 1800


def pluginy():
    """Lista pluginów z .claude-plugin/marketplace.json (jedno miejsce do dopisania nowego pluginu)."""
    try:
        dane = json.loads((REPO / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
        nazwy = [p["name"] for p in dane.get("plugins", []) if p.get("name")]
        if nazwy:
            return nazwy
    except Exception:
        pass
    return ["rdzen", "kierownik", "jakosc", "stack-strona-statyczna", "oszczedzanie", "prompty",
            "powiadomienia", "panel-postepu", "pasek-kierownika"]


def git(*args, timeout=8):
    r = subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True,
                       timeout=timeout, encoding="utf-8", errors="replace")
    return r.returncode, r.stdout.strip()


def w_tle(polecenia):
    skrypt = " && ".join(polecenia)
    flagi = 0x08000000 | 0x00000008 if os.name == "nt" else 0  # bez okna, odłączony
    subprocess.Popen(skrypt, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     creationflags=flagi, start_new_session=(os.name != "nt"))


def wersja_tuple(v):
    try:
        return tuple(int(x) for x in str(v).split(".")[:3])
    except ValueError:
        return (0, 0, 0)


def zainstalowane():
    try:
        p = Path.home() / ".claude" / "plugins" / "installed_plugins.json"
        dane = json.loads(p.read_text(encoding="utf-8")).get("plugins") or {}
    except Exception:
        return {}
    wynik = {}
    for klucz, wpisy in dane.items():
        nazwa, _, katalog = klucz.partition("@")
        if katalog == "moje-narzedzia":
            wersje = [w.get("version", "") for w in (wpisy if isinstance(wpisy, list) else [wpisy])]
            wynik[nazwa] = max(wersje, key=wersja_tuple) if wersje else ""
    return wynik


def wersja_z(ref, plugin):
    if ref is None:
        p = REPO / "plugins" / plugin / ".claude-plugin" / "plugin.json"
        try:
            return json.loads(p.read_text(encoding="utf-8")).get("version", "")
        except Exception:
            return ""
    kod, out = git("show", f"{ref}:plugins/{plugin}/.claude-plugin/plugin.json")
    try:
        return json.loads(out).get("version", "") if kod == 0 else ""
    except Exception:
        return ""


def raport():
    """Tabela wersji; zwraca liczbę pluginów, gdzie instalacja jest starsza niż GitHub."""
    git("fetch", "--quiet", "origin", timeout=30)
    _, galaz = git("rev-parse", "--abbrev-ref", "HEAD")
    inst = zainstalowane()
    print(f"| plugin | GitHub (origin/main) | kopia na D ({galaz}) | zainstalowane |")
    print("|---|---|---|---|")
    stare = 0
    for p in pluginy():
        gh, d, i = wersja_z("origin/main", p), wersja_z(None, p), inst.get(p, "-")
        znak = ""
        if gh and i != "-" and wersja_tuple(i) < wersja_tuple(gh):
            znak, stare = " (starsza)", stare + 1
        print(f"| {p} | {gh or '-'} | {d or '-'} | {i}{znak} |")
    print(f"Starszych instalacji: {stare}")
    return stare


def teraz():
    """/aktualizuj na laptopie: wszystko od razu, z czekaniem na wynik."""
    _, brudne = git("status", "--porcelain")
    if brudne:
        print("Kopia na D ma niewysłane zmiany - pomijam pobranie (najpierw commit i push).")
    else:
        kod, _ = git("pull", "--ff-only", "--quiet", timeout=60)
        print("Pobranie z GitHub: " + ("OK" if kod == 0 else "nieudane (kopia nie jest na main albo rozjechana)"))
    for polecenie in (["claude", "plugin", "marketplace", "update", "moje-narzedzia"],
                      *[["claude", "plugin", "update", f"{p}@moje-narzedzia"] for p in pluginy()]):
        try:
            r = subprocess.run(polecenie, capture_output=True, text=True, timeout=180, encoding="utf-8",
                               errors="replace", shell=(os.name == "nt"))
            print(f"{' '.join(polecenie[1:])}: {'OK' if r.returncode == 0 else 'błąd ' + (r.stderr or r.stdout)[-200:]}")
        except Exception as e:
            print(f"{' '.join(polecenie[1:])}: {e}")
    subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("codex_skills.py")), "zastosuj"],
                   capture_output=True, timeout=60)
    print("Linki skilli Codex: odświeżone")
    _, po = git("rev-parse", "HEAD")
    try:
        stan = json.loads(ZNACZNIK.read_text(encoding="utf-8")) if ZNACZNIK.exists() else {}
    except Exception:
        stan = {}
    stan.update(czas=time.time(), zainstalowany=po)
    ZNACZNIK.parent.mkdir(parents=True, exist_ok=True)
    ZNACZNIK.write_text(json.dumps(stan), encoding="utf-8")
    raport()
    print("Nowe wersje działają od następnej sesji (albo po /clear).")


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    if not (REPO / ".git").exists():
        if len(sys.argv) > 1:
            print(f"Brak kopii repo w {REPO} (np. chmura) - tu aktualizuje „Check for updates” na claude.ai.")
        return
    if "--raport" in sys.argv:
        raport()
        return
    if "--teraz" in sys.argv:
        teraz()
        return
    try:
        stan = json.loads(ZNACZNIK.read_text(encoding="utf-8")) if ZNACZNIK.exists() else {}
    except Exception:
        stan = {}
    if time.time() - stan.get("czas", 0) < CO_ILE_S:
        return
    komunikat = ""
    try:
        _, brudne = git("status", "--porcelain")
        _, przed = git("rev-parse", "HEAD")
        if brudne:
            komunikat = ("Narzędzia: w D:\\Claude\\moje-narzedzia są niewysłane zmiany. "
                         "Zaproponuj użytkownikowi jednym zdaniem commit + push (i podniesienie wersji pluginu), "
                         "żeby chmura i Codex miały to samo.")
        else:
            git("pull", "--ff-only", "--quiet", timeout=20)
        _, po = git("rev-parse", "HEAD")
        if po and po != stan.get("zainstalowany"):
            w_tle(["claude plugin marketplace update moje-narzedzia"]
                  + [f"claude plugin update {p}@moje-narzedzia" for p in pluginy()])
            stan["zainstalowany"] = po
            # linki skilli dla Codex (~/.agents/skills); wynik połykamy, żeby nie zepsuć JSON hooka
            subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("codex_skills.py")), "zastosuj"],
                           capture_output=True, timeout=20)
        stan["czas"] = time.time()
        ZNACZNIK.parent.mkdir(parents=True, exist_ok=True)
        ZNACZNIK.write_text(json.dumps(stan), encoding="utf-8")
    except Exception:
        return
    if komunikat:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart",
                                                 "additionalContext": komunikat}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
