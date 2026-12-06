"""Kopia narzędzi w repo projektu: skille i hooki z moje-narzedzia jako zwykłe pliki `.claude/`.

Po co: sesja w chmurze Anthropic nie instaluje pluginów z katalogu wskazanego w repo
(`extraKnownMarketplaces` jest tam pomijane), ale czyta `.claude/skills/` i hooki z `.claude/settings.json`.
Kopia działa tylko w chmurze: hooki mają bramkę `CLAUDE_CODE_REMOTE`, a skille są wyłączone na laptopie
przez `skillOverrides` w `.claude/settings.local.json` (ten plik nie trafia do repo).
Co kopiować: `kopia.json` w katalogu głównym moje-narzedzia. Pełny opis: docs/KOPIA-W-PROJEKTACH.md.

Użycie (Python 3.8+, bez bibliotek, Windows i Linux):
  python kopia.py zastosuj [--projekt DIR] [--zrodlo DIR] [--ci] [--commit] [--push]
  python kopia.py sprawdz  [--projekt DIR] [--zrodlo DIR]      # kod wyjścia 1 = kopia nieaktualna
  python kopia.py odlacz   [--projekt DIR]                     # usuwa kopię z projektu
  python kopia.py --auto                                       # hook SessionStart na laptopie
Źródło (kolejno): --zrodlo, zmienna MOJE_NARZEDZIA_ZRODLO, repo, w którym leży ten skrypt,
  ~/.claude/plugins/marketplaces/moje-narzedzia (opublikowana wersja katalogu).
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path

KATALOG_KOPII = ".claude/narzedzia"          # skrypty hooków + wersja.json + README.md
KATALOG_SKILLI = ".claude/skills"
ZNACZNIK_HOOKA = "/.claude/narzedzia/"        # po tym rozpoznajemy nasze hooki w settings.json
BRAMKA = '[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0; '
MARKETPLACE = "moje-narzedzia"
README = """# Kopia narzędzi z moje-narzedzia (wygenerowana, nie edytuj)

Te pliki działają **tylko w sesji w chmurze**. Na laptopie te same narzędzia dają pluginy z moje-narzedzia,
a kopia jest wyłączona (hooki: bramka `CLAUDE_CODE_REMOTE`; skille: `skillOverrides` w `.claude/settings.local.json`).

- Skąd: repo `moje-narzedzia`, lista w `kopia.json`. Wersja: `wersja.json` obok.
- Zmiana narzędzia: edytuj w moje-narzedzia (commit + push). Kopia odświeży się sama
  (start sesji na laptopie albo GitHub Action) albo na komendę `/kopia-narzedzi`.
- Ręczne zmiany w tych plikach zostaną nadpisane.
"""


# ---------- pomocnicze ----------

def wypisz(t):
    try:
        sys.stdout.write(t + "\n")
    except UnicodeEncodeError:
        sys.stdout.write(t.encode("ascii", "replace").decode() + "\n")


def git(katalog, *args, timeout=15):
    try:
        r = subprocess.run(["git", "-C", str(katalog), *args], capture_output=True, text=True,
                           timeout=timeout, encoding="utf-8", errors="replace")
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except Exception as e:  # brak gita, timeout
        return 1, "", str(e)


_TOZSAMOSC = None


def tozsamosc(katalog):
    """Argumenty `-c user.name/-c user.email`, gdy git nie ma ustawionej tożsamości (na tym laptopie nie ma).
    Kolejno: konto z `gh api user` (adres noreply GitHub), potem stała `moje-narzedzia <noreply@local>`."""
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


def czytaj_json(p, domyslnie):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return domyslnie


def zapisz_json(p, dane):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes((json.dumps(dane, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def znajdz_zrodlo(podane=None):
    kandydaci = [podane, os.environ.get("MOJE_NARZEDZIA_ZRODLO"),
                 Path(__file__).resolve().parents[3],
                 Path.home() / ".claude" / "plugins" / "marketplaces" / MARKETPLACE]
    for k in kandydaci:
        if k and (Path(k) / "kopia.json").is_file() and (Path(k) / ".claude-plugin" / "marketplace.json").is_file():
            return Path(k).resolve()
    return None


# ---------- plan kopii ----------

def plan(zrodlo):
    """Zwraca (pliki: {ścieżka_w_projekcie: bajty}, hooki: {zdarzenie: [grupy]}, nazwy_skilli, info)."""
    cfg = json.loads((zrodlo / "kopia.json").read_text(encoding="utf-8"))
    pliki, skille = {}, []
    for s in cfg["skille"]:
        folder = zrodlo / s
        if not (folder / "SKILL.md").is_file():
            raise SystemExit(f"Błąd kopia.json: brak {s}/SKILL.md")
        nazwa = folder.name
        skille.append(nazwa)
        for f in sorted(folder.rglob("*")):
            if f.is_file() and "__pycache__" not in f.parts and f.suffix != ".pyc":
                pliki[f"{KATALOG_SKILLI}/{nazwa}/{f.relative_to(folder).as_posix()}"] = f.read_bytes()
    for s in cfg["skrypty"]:
        f = zrodlo / s
        if not f.is_file():
            raise SystemExit(f"Błąd kopia.json: brak pliku {s}")
        pliki[f"{KATALOG_KOPII}/{f.name}"] = f.read_bytes()
    pliki[f"{KATALOG_KOPII}/README.md"] = README.encode("utf-8")
    hooki = {}
    for h in cfg["hooki"]:
        polecenie = BRAMKA + f'python3 "$CLAUDE_PROJECT_DIR/{KATALOG_KOPII}/{h["skrypt"]}"'
        grupa = {"hooks": [{"type": "command", "command": polecenie, "timeout": h.get("timeout", 10)}]}
        if h.get("matcher"):
            grupa = {"matcher": h["matcher"], **grupa}
        hooki.setdefault(h["zdarzenie"], []).append(grupa)
    skrot = hashlib.sha256()
    for k in sorted(pliki):
        skrot.update(k.encode() + b"\0" + pliki[k] + b"\0")
    skrot.update(json.dumps(hooki, sort_keys=True).encode())
    _, commit, _ = git(zrodlo, "rev-parse", "--short", "HEAD")
    _, data, _ = git(zrodlo, "log", "-1", "--format=%ct")
    info = {"skrot": skrot.hexdigest()[:16], "zrodlo_commit": commit or None,
            "zrodlo_data": int(data) if data.isdigit() else None}
    return pliki, hooki, skille, info


# ---------- operacje na projekcie ----------

def scal_settings(projekt, hooki, usun_tylko=False):
    """Podmienia nasze hooki w .claude/settings.json, cudze zostawia. Usuwa martwy wpis katalogu."""
    p = projekt / ".claude" / "settings.json"
    stary = czytaj_json(p, None) if p.exists() else {}
    if stary is None:
        raise SystemExit(f"Błąd: {p} to niepoprawny JSON — popraw ręcznie i uruchom ponownie.")
    s = json.loads(json.dumps(stary))
    wszystkie = s.get("hooks", {})
    for zdarzenie in list(wszystkie):
        grupy = []
        for g in wszystkie[zdarzenie]:
            hs = [h for h in g.get("hooks", []) if ZNACZNIK_HOOKA not in h.get("command", "")]
            if hs:
                grupy.append({**g, "hooks": hs})
        if grupy:
            wszystkie[zdarzenie] = grupy
        else:
            del wszystkie[zdarzenie]
    if not usun_tylko:
        for zdarzenie, grupy in hooki.items():
            wszystkie.setdefault(zdarzenie, []).extend(grupy)
    if wszystkie:
        s["hooks"] = wszystkie
    else:
        s.pop("hooks", None)
    # Wpis katalogu moje-narzedzia w repo nic nie daje w chmurze, a na laptopie dubluje ustawienie globalne.
    em = s.get("extraKnownMarketplaces", {})
    em.pop(MARKETPLACE, None)
    if not em:
        s.pop("extraKnownMarketplaces", None)
    ep = {k: v for k, v in s.get("enabledPlugins", {}).items() if not k.endswith("@" + MARKETPLACE)}
    if ep:
        s["enabledPlugins"] = ep
    else:
        s.pop("enabledPlugins", None)
    if s == stary:
        return False
    if s:
        zapisz_json(p, s)
    elif p.exists():
        p.unlink()
    return True


def ustaw_lokalne(projekt, skille, wylacz=True):
    """Laptop: skillOverrides = off dla skopiowanych skilli (pluginy dają te same jako rdzen:end itd.)."""
    p = projekt / ".claude" / "settings.local.json"
    s = czytaj_json(p, {}) if p.exists() else {}
    so = s.get("skillOverrides", {})
    przed = dict(so)
    for n in skille:
        if wylacz:
            so[n] = "off"
        else:
            so.pop(n, None)
    if so == przed:
        return False
    if so:
        s["skillOverrides"] = so
    else:
        s.pop("skillOverrides", None)
    zapisz_json(p, s)
    return True


def pilnuj_gitignore(projekt):
    p = projekt / ".gitignore"
    t = p.read_text(encoding="utf-8") if p.exists() else ""
    if ".claude/settings.local.json" in t:
        return False
    p.write_text(t + ("" if t.endswith("\n") or not t else "\n") + ".claude/settings.local.json\n",
                 encoding="utf-8", newline="\n")
    return True


def zastosuj(projekt, zrodlo, ci=False):
    """Zwraca listę zmienionych ścieżek (względnych)."""
    pliki, hooki, skille, info = plan(zrodlo)
    wersja_p = projekt / KATALOG_KOPII / "wersja.json"
    stara = czytaj_json(wersja_p, {})
    zmienione = []
    for rel, dane in pliki.items():
        cel = projekt / rel
        if not cel.is_file() or cel.read_bytes() != dane:
            cel.parent.mkdir(parents=True, exist_ok=True)
            cel.write_bytes(dane)
            zmienione.append(rel)
    for rel in stara.get("pliki", []):  # pliki z poprzedniej wersji, których już nie ma w planie
        if rel not in pliki and (projekt / rel).is_file():
            (projekt / rel).unlink()
            zmienione.append(rel)
            try:
                (projekt / rel).parent.rmdir()  # tylko jeśli pusty
            except OSError:
                pass
    if scal_settings(projekt, hooki):
        zmienione.append(".claude/settings.json")
    if pilnuj_gitignore(projekt):
        zmienione.append(".gitignore")
    if not ci:
        stare_skille = set(stara.get("skille", [])) - set(skille)
        if stare_skille:
            ustaw_lokalne(projekt, stare_skille, wylacz=False)
        ustaw_lokalne(projekt, skille)  # plik lokalny, poza repo — nie liczy się do commita
    if zmienione or stara.get("skrot") != info["skrot"]:
        nowa = {**info, "skille": skille, "pliki": sorted(pliki),
                "zaktualizowano": time.strftime("%Y-%m-%d %H:%M")}
        zapisz_json(wersja_p, nowa)
        zmienione.append(f"{KATALOG_KOPII}/wersja.json")
    return zmienione, info


def sprawdz(projekt, zrodlo):
    pliki, hooki, _, info = plan(zrodlo)
    rozne = [r for r, d in pliki.items() if not (projekt / r).is_file() or (projekt / r).read_bytes() != d]
    return rozne, info


def odlacz(projekt):
    wersja_p = projekt / KATALOG_KOPII / "wersja.json"
    stara = czytaj_json(wersja_p, {})
    zmienione = []
    for rel in stara.get("pliki", []) + [f"{KATALOG_KOPII}/wersja.json"]:
        if (projekt / rel).is_file():
            (projekt / rel).unlink()
            zmienione.append(rel)
    for d in sorted({(projekt / r).parent for r in zmienione}, key=lambda x: -len(x.parts)):
        try:
            d.rmdir()
        except OSError:
            pass
    if scal_settings(projekt, {}, usun_tylko=True):
        zmienione.append(".claude/settings.json")
    ustaw_lokalne(projekt, stara.get("skille", []), wylacz=False)
    return zmienione


def zatwierdz(projekt, zmienione, info, push=False, push_w_tle=False):
    """Commit tylko plików kopii (cudze zmiany w repo zostają nietknięte)."""
    if not (projekt / ".git").exists():
        return "brak repo git — bez commita"
    sciezki = sorted(set(zmienione))
    # Push wysłałby całą gałąź: jeśli użytkownik ma własne niewysłane commity, nie publikujemy ich bez pytania.
    kod, ile, _ = git(projekt, "rev-list", "--count", "@{u}..HEAD")
    wlasne = int(ile) if kod == 0 and ile.isdigit() else 0
    git(projekt, "add", "-A", "--", *sciezki)
    kod, _, _ = git(projekt, "diff", "--cached", "--quiet", "--", *sciezki)
    if kod == 0:
        return "pliki zgodne z ostatnim commitem — bez commita"
    kod, out, err = git(projekt, *tozsamosc(projekt), "commit", "-m",
                        f"narzedzia: kopia {info['skrot'][:7]} (moje-narzedzia {info.get('zrodlo_commit') or '?'})",
                        "--only", "--", *sciezki)
    if kod:
        return f"commit nieudany: {(err or out)[:200]}"
    wynik = "commit zrobiony"
    kod, upstream, _ = git(projekt, "rev-parse", "--abbrev-ref", "@{u}")
    if push and kod == 0 and wlasne:
        wynik += (f", push pominięty: na gałęzi są {wlasne} Twoje niewysłane commity "
                  "(zapytaj użytkownika, czy wysłać wszystko razem)")
    elif push and kod == 0:
        if push_w_tle:
            flagi = 0x08000000 | 0x00000008 if os.name == "nt" else 0
            subprocess.Popen(["git", "-C", str(projekt), "push", "--quiet"], stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL, creationflags=flagi, start_new_session=(os.name != "nt"))
            wynik += f", push do {upstream} w tle"
        else:
            kod, _, err = git(projekt, "push", "--quiet", timeout=60)
            wynik += f", push do {upstream}" if kod == 0 else f", push nieudany: {err[:200]}"
    elif push:
        wynik += ", bez push (gałąź bez upstream)"
    return wynik


# ---------- tryb hooka (laptop) ----------

def auto():
    """SessionStart na laptopie: odśwież kopię, jeśli projekt ją ma, a źródło jest nowsze. Cisza przy braku zmian."""
    if os.environ.get("CLAUDE_CODE_REMOTE") == "true":
        return
    try:
        dane = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    except Exception:
        dane = {}
    projekt = Path(os.environ.get("CLAUDE_PROJECT_DIR") or dane.get("cwd") or os.getcwd())
    wersja = czytaj_json(projekt / KATALOG_KOPII / "wersja.json", None)
    zrodlo = znajdz_zrodlo()
    if wersja is None or zrodlo is None or zrodlo == projekt.resolve():
        return  # projekt bez kopii (opt-in przez /kopia-narzedzi albo /nowy-projekt)
    rozne, info = sprawdz(projekt, zrodlo)
    if not rozne and wersja.get("skrot") == info["skrot"]:
        return
    # Nie cofaj kopii: GitHub Action mógł już wgrać nowszą wersję niż ta w lokalnym katalogu.
    if (wersja.get("zrodlo_data") or 0) > (info.get("zrodlo_data") or 0):
        return
    komunikat = ""
    if (projekt / ".git").exists():
        git(projekt, "fetch", "--quiet", timeout=8)
        kod, ile, _ = git(projekt, "rev-list", "--count", "HEAD..@{u}")
        if kod == 0 and ile.isdigit() and int(ile) > 0:
            komunikat = (f"Narzędzia: kopia w projekcie jest nieaktualna, ale gałąź jest {ile} commit(ów) za zdalną. "
                         "Zaproponuj użytkownikowi `git pull`, potem /kopia-narzedzi.")
    if not komunikat:
        zmienione, info = zastosuj(projekt, zrodlo)
        wynik = zatwierdz(projekt, zmienione, info, push=True, push_w_tle=True) if zmienione else "bez zmian"
        komunikat = (f"Narzędzia: odświeżono kopię w projekcie do wersji {info['skrot'][:7]} "
                     f"({len(zmienione)} plików; {wynik}). Wspomnij o tym jednym zdaniem.")
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart",
                                             "additionalContext": komunikat}}, ensure_ascii=False))


# ---------- CLI ----------

def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    if "--auto" in sys.argv:
        try:
            auto()
        except Exception:
            pass  # hook nigdy nie blokuje startu
        return
    ap = argparse.ArgumentParser(description="Kopia narzędzi moje-narzedzia w repo projektu (tylko chmura).")
    ap.add_argument("akcja", choices=["zastosuj", "sprawdz", "odlacz"])
    ap.add_argument("--projekt", default=os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
    ap.add_argument("--zrodlo")
    ap.add_argument("--ci", action="store_true", help="bez .claude/settings.local.json (GitHub Action)")
    ap.add_argument("--commit", action="store_true")
    ap.add_argument("--push", action="store_true")
    a = ap.parse_args()
    projekt = Path(a.projekt).resolve()
    if a.akcja == "odlacz":
        zm = odlacz(projekt)
        wypisz(f"Odłączono kopię: {len(zm)} plików usuniętych/zmienionych.")
        if a.commit and zm:
            wypisz(zatwierdz(projekt, zm, {"skrot": "odlacz", "zrodlo_commit": "-"}, push=a.push))
        return
    zrodlo = znajdz_zrodlo(a.zrodlo)
    if zrodlo is None:
        raise SystemExit("Nie znaleziono źródła moje-narzedzia (kopia.json). Podaj --zrodlo.")
    if zrodlo == projekt:
        raise SystemExit("Projekt to samo repo moje-narzedzia — kopia niepotrzebna.")
    if a.akcja == "sprawdz":
        rozne, info = sprawdz(projekt, zrodlo)
        wersja = czytaj_json(projekt / KATALOG_KOPII / "wersja.json", {})
        if rozne or wersja.get("skrot") != info["skrot"]:
            wypisz(f"NIEAKTUALNA: {len(rozne)} plików różni się od źródła {zrodlo} "
                   f"(źródło {info['skrot'][:7]}, projekt {str(wersja.get('skrot'))[:7]}).")
            sys.exit(1)
        wypisz(f"AKTUALNA: wersja {info['skrot'][:7]} (moje-narzedzia {info.get('zrodlo_commit')}).")
        return
    zmienione, info = zastosuj(projekt, zrodlo, ci=a.ci)
    wypisz(f"Źródło: {zrodlo} ({info.get('zrodlo_commit')}), wersja kopii {info['skrot'][:7]}.")
    wypisz(f"Zmienione pliki: {len(zmienione)}" + ("".join(f"\n  {z}" for z in zmienione[:40])))
    if a.commit and zmienione:
        wynik = zatwierdz(projekt, zmienione, info, push=a.push)
        wypisz(wynik)
        if "nieudany" in wynik:
            sys.exit(1)


if __name__ == "__main__":
    main()
