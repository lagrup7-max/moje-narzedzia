"""Synchronizacja skilli z moje-narzedzia do Codex (~/.agents/skills).

Dla każdego plugins/*/skills/<nazwa>/SKILL.md tworzy link (Windows: junction,
Linux/macOS: symlink) ~/.agents/skills/<nazwa> -> folder skilla w repo.
Usuwa tylko martwe linki, które wskazują do repo moje-narzedzia (sam link,
nigdy zawartość). Zwykłych folderów i obcych linków nie rusza.

Użycie:  python -I codex_skills.py [sprawdz|zastosuj]   (domyślnie: sprawdz)
"""
import os
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]          # .../moje-narzedzia
CEL = Path.home() / ".agents" / "skills"
WIN = os.name == "nt"


def czy_link(p: Path) -> bool:
    return p.is_symlink() or (hasattr(p, "is_junction") and p.is_junction())


def dokad(p: Path) -> str:
    try:
        return os.path.normcase(os.path.abspath(os.readlink(p).replace("\\\\?\\", "")))
    except OSError:
        return ""


def skille() -> dict:
    wynik = {}
    for f in sorted((REPO / "plugins").glob("*/skills/*/SKILL.md")):
        nazwa = f.parent.name
        if nazwa in wynik:
            sys.exit(f"Dwa skille o tej samej nazwie: {nazwa}")
        wynik[nazwa] = f.parent
    return wynik


def usun_link(p: Path):
    if WIN:
        subprocess.run(["cmd", "/c", "rmdir", str(p)], check=True)  # usuwa sam junction
    else:
        p.unlink()


def utworz_link(p: Path, cel: Path):
    if WIN:
        subprocess.run(["cmd", "/c", "mklink", "/J", str(p), str(cel)], check=True,
                       stdout=subprocess.DEVNULL)
    else:
        p.symlink_to(cel, target_is_directory=True)


def main():
    tryb = sys.argv[1] if len(sys.argv) > 1 else "sprawdz"
    if tryb not in ("sprawdz", "zastosuj"):
        sys.exit(__doc__)
    zrob = tryb == "zastosuj"
    CEL.mkdir(parents=True, exist_ok=True)
    repo_nc = os.path.normcase(str(REPO))
    zmiany = 0

    # 1. martwe lub zbędne linki do repo
    potrzebne = skille()
    for p in sorted(CEL.iterdir()):
        if not czy_link(p):
            continue
        t = dokad(p)
        if not t.startswith(repo_nc):
            continue
        dobry = p.name in potrzebne and t == os.path.normcase(str(potrzebne[p.name])) and Path(t).exists()
        if not dobry:
            print(f"usuń link: {p.name} -> {t}")
            zmiany += 1
            if zrob:
                usun_link(p)

    # 2. brakujące linki
    for nazwa, folder in potrzebne.items():
        p = CEL / nazwa
        if czy_link(p) and Path(dokad(p)).exists():
            continue
        if p.exists() and not czy_link(p):
            print(f"POMIJAM {nazwa}: w {CEL} jest zwykły folder o tej nazwie")
            continue
        print(f"dodaj link: {nazwa} -> {folder}")
        zmiany += 1
        if zrob:
            utworz_link(p, folder)

    stan = "zastosowano" if zrob else "do zrobienia"
    print(f"Skille w repo: {len(potrzebne)}; zmiany {stan}: {zmiany}")


if __name__ == "__main__":
    main()
