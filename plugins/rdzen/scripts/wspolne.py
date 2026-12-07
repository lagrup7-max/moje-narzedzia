"""Wspólne funkcje skryptów rdzenia (bez bibliotek, Windows i Linux)."""
import subprocess

_TOZSAMOSC = None


def git(katalog, *args, timeout=15):
    try:
        r = subprocess.run(["git", "-C", str(katalog), *args], capture_output=True, text=True,
                           timeout=timeout, encoding="utf-8", errors="replace")
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except Exception as e:  # brak gita, timeout
        return 1, "", str(e)


def tozsamosc(katalog):
    """Argumenty `-c user.name/-c user.email`, gdy git nie ma ustawionej tożsamości (na tym laptopie nie ma).
    Kolejno: konto z `gh api user` (adres noreply GitHub), potem stała `moje-narzedzia <noreply@local>`.
    Nigdy prawdziwy e-mail."""
    global _TOZSAMOSC
    if _TOZSAMOSC is not None:
        return _TOZSAMOSC
    kod, _, _ = git(katalog, "var", "GIT_AUTHOR_IDENT")
    if kod == 0:
        _TOZSAMOSC = []
        return _TOZSAMOSC
    nazwa, mail = "moje-narzedzia", "noreply@local"
    try:
        r = subprocess.run(["gh", "api", "user", "--jq", '.login + " " + (.id|tostring)'], capture_output=True,
                           text=True, timeout=10, encoding="utf-8", errors="replace")
        if r.returncode == 0 and len(r.stdout.split()) == 2:
            login, ident = r.stdout.split()
            nazwa, mail = login, f"{ident}+{login}@users.noreply.github.com"
    except Exception:
        pass
    _TOZSAMOSC = ["-c", f"user.name={nazwa}", "-c", f"user.email={mail}"]
    return _TOZSAMOSC
