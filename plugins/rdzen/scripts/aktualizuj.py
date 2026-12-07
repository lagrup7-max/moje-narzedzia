"""Hook SessionStart (tylko laptop): pilnuje, żeby narzędzia były aktualne bez pamiętania o poleceniach.

1. Jeśli istnieje lokalna kopia repo (MOJE_NARZEDZIA lub D:/Claude/moje-narzedzia):
   - są niewysłane zmiany -> przypomnienie w kontekście (commit + push), bez pobierania,
   - czysto -> `git pull --ff-only` (Codex czyta tę kopię, więc od razu ma nowe skille).
2. Gdy pobranie przyniosło nowe commity albo kopia jest przed instalacją, w tle (bez czekania)
   uruchamia `claude plugin marketplace update moje-narzedzia` i `claude plugin update` dla pluginów,
   żeby kolejna sesja miała nowe wersje. Najczęściej raz na 30 min.
W chmurze kopii nie ma -> nic nie robi (tam pluginy instalują się świeżo z GitHub przy każdej sesji).
Każdy błąd = brak wyjścia.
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


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    if not (REPO / ".git").exists():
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
