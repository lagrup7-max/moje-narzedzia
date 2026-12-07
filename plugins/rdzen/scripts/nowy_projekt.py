"""Nowy projekt z szablonu: folder, pliki startowe, git, prywatne repo na GitHub (kopia narzędzi tylko z --kopia).

Użycie (Python 3.8+, bez bibliotek, Windows i Linux):
  python nowy_projekt.py <nazwa> [--opis "jedno zdanie"] [--gdzie DIR] [--bez-numeru] [--bez-github] [--publiczne] [--kopia]
Folder: <gdzie>/<NNN><nazwa> (NNN = kolejny numer, jak 008test-framework); repo GitHub: <nazwa>.
--gdzie domyślnie: zmienna MOJE_PROJEKTY, potem D:/Claude/Claude-Code/PROJEKTY (jeśli istnieje), potem bieżący katalog.
Szablon: ../szablon (CLAUDE.md, AGENTS.md, docs/decyzje.md, gitignore, gitattributes) + wzór STAN z ../skills/end/STAN-wzor.md.
Narzędzia w chmurze dają pluginy z katalogu moje-narzedzia dodanego na koncie claude.ai (od 2026-12-06),
więc kopia w repo jest domyślnie pomijana. --kopia (zapas): kopia w .claude/ + temat "moje-narzedzia" dla GitHub Action.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

TU = Path(__file__).resolve().parent
SZABLON = TU.parent / "szablon"
WZOR_STAN = TU.parent / "skills" / "end" / "STAN-wzor.md"
DOMYSLNE_GDZIE = "D:/Claude/Claude-Code/PROJEKTY"


def uruchom(*args, cwd=None, timeout=120):
    r = subprocess.run(list(args), cwd=cwd, capture_output=True, text=True, timeout=timeout,
                       encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout + r.stderr).strip()


def kolejny_numer(gdzie):
    nums = [int(m.group(1)) for p in gdzie.iterdir() if p.is_dir() and (m := re.match(r"(\d{3})", p.name))]
    return f"{(max(nums) + 1) if nums else 1:03d}"


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("nazwa")
    ap.add_argument("--opis", default="<jedno zdanie: co powstaje i dla kogo>")
    ap.add_argument("--gdzie")
    ap.add_argument("--bez-numeru", action="store_true")
    ap.add_argument("--bez-github", action="store_true")
    ap.add_argument("--publiczne", action="store_true")
    ap.add_argument("--kopia", action="store_true", help="zapas: kopia narzędzi w repo (gdy pluginy z konta nie działają)")
    a = ap.parse_args()

    nazwa = re.sub(r"[^a-z0-9-]+", "-", a.nazwa.lower()).strip("-")
    if not nazwa:
        raise SystemExit("Błąd: pusta nazwa po oczyszczeniu (dozwolone: litery, cyfry, myślnik).")
    gdzie = Path(a.gdzie or os.environ.get("MOJE_PROJEKTY")
                 or (DOMYSLNE_GDZIE if Path(DOMYSLNE_GDZIE).is_dir() else os.getcwd()))
    gdzie.mkdir(parents=True, exist_ok=True)
    folder = gdzie / (nazwa if a.bez_numeru else kolejny_numer(gdzie) + nazwa)
    if folder.exists():
        raise SystemExit(f"Błąd: {folder} już istnieje.")

    data = time.strftime("%Y-%m-%d")
    zamiany = {"{{NAZWA}}": nazwa, "{{OPIS}}": a.opis, "{{DATA}}": data}

    def wstaw(tekst):
        for k, v in zamiany.items():
            tekst = tekst.replace(k, v)
        return tekst

    folder.mkdir(parents=True)
    for f in SZABLON.rglob("*"):
        if f.is_file():
            rel = f.relative_to(SZABLON).as_posix()
            rel = {"gitignore": ".gitignore", "gitattributes": ".gitattributes"}.get(rel, rel)
            cel = folder / rel
            cel.parent.mkdir(parents=True, exist_ok=True)
            cel.write_text(wstaw(f.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
    # Wypełnia wszystkie pola wzoru, żeby zajawka nowej sesji od razu wskazała /pomysl.
    pola = {
        "<nazwa projektu>": nazwa,
        "<jedno zdanie: co powstaje i dla kogo>": a.opis,
        "<etap 1 pomysł | 2 projekt | 3 plan | 4 budowa | 5 kontrola | 6 wydanie | 7 rozwój>":
            "etap 1 pomysł - jeszcze nie zaczęty",
        "<wybrany w etapie 1 albo „jeszcze nie wybrany”>": "jeszcze nie wybrany (wybór w /pomysl)",
        "<chmura | lokalnie — powód>": "chmura (claude.ai/code, także z telefonu)",
        "<pierwsza czynność następnej sesji>": "Wpisz /pomysl i opisz pomysł jednym zdaniem.",
        "<ostatnie 3–5 decyzji użytkownika z datą>": "brak",
        "<co nie zadziałało i dlaczego>": "brak",
        "<RRRR-MM-DD, narzędzie (Claude/Codex), jedno zdanie>": f"{data}, Claude: projekt założony z szablonu.",
    }
    stan = WZOR_STAN.read_text(encoding="utf-8")
    for k, v in pola.items():
        stan = stan.replace(k, v)
    zostalo = re.findall(r"<(?!!--)[^>\n]*>", re.sub(r"<!--.*?-->", "", stan))
    if zostalo:
        print(f"Uwaga: niewypełnione pola w STAN.md (wzór się zmienił?): {', '.join(zostalo)}")
    (folder / "docs" / "STAN.md").write_text(stan, encoding="utf-8", newline="\n")
    print(f"Folder: {folder}")

    kod, out = uruchom("git", "init", "-q", "-b", "main", cwd=folder)
    if kod:
        raise SystemExit(f"git init nieudany: {out}")
    # Autor commitów zapisany w repo (adres noreply GitHub), żeby żaden model nie wpisał prawdziwego e-maila.
    sys.path.insert(0, str(TU))
    from kopia import tozsamosc  # ta sama logika tożsamości co przy kopii
    for klucz_wartosc in tozsamosc(folder)[1::2]:
        klucz, wartosc = klucz_wartosc.split("=", 1)
        uruchom("git", "config", klucz, wartosc, cwd=folder)
    if a.kopia:
        kod, out = uruchom(sys.executable, str(TU / "kopia.py"), "zastosuj", "--projekt", str(folder), cwd=folder)
        print(out.splitlines()[0] if out else "kopia: brak wyjścia")
        if kod:
            raise SystemExit(f"Kopia narzędzi nieudana: {out[-400:]}")
    else:
        print("Narzędzia w chmurze: pluginy z konta claude.ai (bez kopii w repo).")
    uruchom("git", "add", "-A", cwd=folder)
    kod, out = uruchom("git", "commit", "-q", "-m",
                       f"start: projekt {nazwa} z szablonu moje-narzedzia", cwd=folder)
    if kod:
        raise SystemExit(f"commit nieudany: {out}")
    print("Git: pierwszy commit zrobiony.")

    if a.bez_github:
        print("GitHub: pominięto (--bez-github).")
        return
    if not shutil.which("gh"):
        print("GitHub: brak programu gh — repo załóż później: gh repo create <nazwa> --private --source . --push")
        return
    widocznosc = "--public" if a.publiczne else "--private"
    kod, out = uruchom("gh", "repo", "create", nazwa, widocznosc, "--source", ".", "--remote", "origin", "--push",
                       cwd=folder, timeout=180)
    if kod:
        print(f"GitHub: nie udało się założyć repo: {out[-300:]}")
        return
    kod, wlasciciel = uruchom("gh", "api", "user", "--jq", ".login")
    repo = f"{wlasciciel}/{nazwa}" if kod == 0 else nazwa
    if not a.kopia:
        print(f"GitHub: {repo} ({widocznosc[2:]}).")
        return
    kod, out = uruchom("gh", "repo", "edit", repo, "--add-topic", "moje-narzedzia", cwd=folder)
    print(f"GitHub: {repo} ({widocznosc[2:]}), temat moje-narzedzia: {'tak' if kod == 0 else 'nie — ' + out[-150:]}")


if __name__ == "__main__":
    main()
