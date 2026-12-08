"""Kontrola repo moje-narzedzia - uruchamia ją GitHub Action przy każdym push i PR (też lokalnie).

  python -I scripts/kontrola_repo.py [--baza REF] [--repo DIR]

Sprawdza:
 1. każdy plik .json się wczytuje,
 2. marketplace.json <-> plugins/: każdy wpis ma folder z plugin.json o tej samej nazwie i wersji X.Y.Z,
    każdy folder w plugins/ jest w marketplace,
 3. skille: SKILL.md ma name i description, name = nazwa folderu, nazwy unikalne w całym repo,
 4. każdy skill i plugin ma wpis w KATALOG.md,
 5. CHANGELOG (plugins/rdzen/CHANGELOG.md) ma wiersz z aktualną wersją każdego pluginu,
 6. hooks.json wskazuje istniejące skrypty,
 7. każdy plik .py się kompiluje, a testy skryptów (--test) przechodzą,
 8. z --baza: plugin ze zmienionymi plikami (poza evals/ i CHANGELOG) ma wyższą wersję niż w bazie,
 9. kopie plików między pluginami (KOPIE) są identyczne z oryginałem,
10. moduły hooków (.tsx/.ts w plugins/) nie mają ścieżek z dysku D (w chmurze go nie ma);
    wyjątek: plik z komentarzem „kontrola-repo: dysk D celowo” (dysk D jako dane, np. strażnik D, nie odczyt z dysku).
Wynik: lista BŁĄD/UWAGA i podsumowanie. Kod wyjścia 1 przy choć jednym błędzie.
Tylko biblioteka standardowa; Windows i Linux.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

POMIJANE = {".git", "node_modules", "__pycache__", "results"}
# kopia -> oryginał: plugin w chmurze widzi tylko własny folder, więc pasek nosi kopie
KOPIE = {
    "plugins/pasek-kierownika/dane/KATALOG.md": "plugins/rdzen/skills/narzedzia/KATALOG.md",
    "plugins/pasek-kierownika/scripts/progress.py": "plugins/panel-postepu/scripts/progress.py",
}
LITERA = "A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ"


class Kontrola:
    def __init__(self, repo):
        self.repo = Path(repo).resolve()
        self.bledy, self.uwagi, self.ok = [], [], 0

    def blad(self, t):
        self.bledy.append(t)

    def zalicz(self):
        self.ok += 1

    def pliki(self, wzor):
        for p in sorted(self.repo.rglob(wzor)):
            if not POMIJANE.intersection(p.relative_to(self.repo).parts):
                yield p

    def rel(self, p):
        return Path(p).relative_to(self.repo).as_posix()

    # 1
    def json_poprawny(self):
        for p in self.pliki("*.json"):
            try:
                json.loads(p.read_text(encoding="utf-8"))
                self.zalicz()
            except Exception as e:
                self.blad(f"zły JSON: {self.rel(p)}: {e}")

    def wczytaj(self, p):
        try:
            return json.loads(Path(p).read_text(encoding="utf-8"))
        except Exception:
            return None

    # 2
    def marketplace(self):
        m = self.wczytaj(self.repo / ".claude-plugin" / "marketplace.json")
        if not isinstance(m, dict):
            self.blad("brak albo zły .claude-plugin/marketplace.json")
            return {}
        wersje = {}
        for wpis in m.get("plugins", []):
            nazwa = wpis.get("name", "")
            folder = (self.repo / wpis.get("source", "")).resolve()
            pj = self.wczytaj(folder / ".claude-plugin" / "plugin.json")
            if not isinstance(pj, dict):
                self.blad(f"plugin {nazwa}: brak albo zły {self.rel(folder)}/.claude-plugin/plugin.json")
                continue
            if pj.get("name") != nazwa:
                self.blad(f"plugin {nazwa}: plugin.json ma name „{pj.get('name')}”")
            wersja = str(pj.get("version", ""))
            if not re.fullmatch(r"\d+\.\d+\.\d+", wersja):
                self.blad(f"plugin {nazwa}: wersja „{wersja}” nie jest w formacie X.Y.Z")
            else:
                wersje[nazwa] = wersja
                self.zalicz()
        foldery = {p.name for p in (self.repo / "plugins").iterdir() if p.is_dir()}
        for brak in sorted(foldery - {w.get("name") for w in m.get("plugins", [])}):
            self.blad(f"folder plugins/{brak} nie ma wpisu w marketplace.json")
        return wersje

    # 3 + 4
    def skille(self, wersje):
        katalog_p = self.repo / "plugins" / "rdzen" / "skills" / "narzedzia" / "KATALOG.md"
        katalog = katalog_p.read_text(encoding="utf-8") if katalog_p.is_file() else ""
        if not katalog:
            self.blad("brak KATALOG.md")
        nazwy = {}
        for p in self.pliki("SKILL.md"):
            t = p.read_text(encoding="utf-8")
            fm = re.match(r"^---\s*\n(.*?)\n---", t, re.S)
            pola = dict(re.findall(r"^([\w-]+):\s*(.+)$", fm.group(1), re.M)) if fm else {}
            nazwa = pola.get("name", "").strip().strip("\"'")
            if not nazwa or not pola.get("description"):
                self.blad(f"{self.rel(p)}: brak name albo description w nagłówku")
                continue
            if nazwa != p.parent.name:
                self.blad(f"{self.rel(p)}: name „{nazwa}” różni się od nazwy folderu „{p.parent.name}”")
            if nazwa in nazwy:
                self.blad(f"skill „{nazwa}” powtarza się: {nazwy[nazwa]} i {self.rel(p)}")
            nazwy[nazwa] = self.rel(p)
            if not re.search(rf"(?<![{LITERA}]){re.escape(nazwa)}(?![{LITERA}-])", katalog):
                self.blad(f"skill „{nazwa}” nie ma wpisu w KATALOG.md")
            else:
                self.zalicz()
        for plugin in wersje:
            if plugin not in katalog:
                self.blad(f"plugin „{plugin}” nie ma wpisu w KATALOG.md")

    # 5
    def changelog(self, wersje):
        p = self.repo / "plugins" / "rdzen" / "CHANGELOG.md"
        if not p.is_file():
            self.blad("brak plugins/rdzen/CHANGELOG.md")
            return
        t = p.read_text(encoding="utf-8")
        for plugin, wersja in wersje.items():
            if re.search(rf"(?<![\w-]){re.escape(plugin)} {re.escape(wersja)}(?![\w.])", t):
                self.zalicz()
            else:
                self.blad(f"CHANGELOG: brak wiersza „{plugin} {wersja}”")

    # 6
    def hooki(self):
        for p in self.pliki("hooks.json"):
            plugin = p.parent.parent
            for skrypt in set(re.findall(r"\$\{CLAUDE_PLUGIN_ROOT\}/([\w./-]+)", p.read_text(encoding="utf-8"))):
                if (plugin / skrypt).is_file():
                    self.zalicz()
                else:
                    self.blad(f"{self.rel(p)}: brak pliku {skrypt}")

    # 7
    def python(self):
        for p in self.pliki("*.py"):
            try:
                compile(p.read_text(encoding="utf-8"), str(p), "exec")
                self.zalicz()
            except SyntaxError as e:
                self.blad(f"{self.rel(p)}: błąd składni w linii {e.lineno}: {e.msg}")
        testy = [
            ["plugins/kierownik/scripts/etap.py", "--test"],
            ["plugins/rdzen/scripts/straznik.py", "--test", "/home/x/.claude/skills/a/SKILL.md"],
            ["plugins/rdzen/scripts/stan_start.py", "--test", "plugins/rdzen/szablon"],
        ]
        for skrypt, *argumenty in testy:
            if not (self.repo / skrypt).is_file():
                continue
            r = subprocess.run([sys.executable, "-I", skrypt, *argumenty], cwd=self.repo, capture_output=True,
                               text=True, encoding="utf-8", errors="replace", timeout=120,
                               env=dict(os.environ, PYTHONIOENCODING="utf-8"))
            if r.returncode == 0:
                self.zalicz()
            else:
                self.blad(f"test {skrypt} nie przeszedł (kod {r.returncode}): {(r.stdout + r.stderr)[-400:]}")

    # 8
    def wersje_podniesione(self, baza, wersje):
        def git(*a):
            r = subprocess.run(["git", "-C", str(self.repo), *a], capture_output=True, text=True,
                               encoding="utf-8", errors="replace")
            return r.returncode, r.stdout
        kod, mb = git("merge-base", baza, "HEAD")
        if kod != 0:
            self.uwagi.append(f"baza „{baza}” niedostępna - pomijam sprawdzenie wersji")
            return
        mb = mb.strip()
        # -z: nazwy bez cudzysłowów i kodów (polskie znaki, spacje), rozdzielone znakiem NUL
        _, zmienione = git("diff", "--name-only", "-z", mb, "HEAD")
        _, robocze = git("status", "--porcelain", "-z", "--untracked-files=all")
        pliki = {f for f in zmienione.split("\0") if f}
        wpisy = robocze.split("\0")
        i = 0
        while i < len(wpisy):
            w = wpisy[i]
            i += 1
            if len(w) < 4:
                continue
            pliki.add(w[3:])
            if w[0] in "RC" and i < len(wpisy):  # przeniesienie/kopia: następny wpis to stara nazwa
                pliki.add(wpisy[i])
                i += 1
        for plugin, wersja in wersje.items():
            prefiks = f"plugins/{plugin}/"
            # CHANGELOG to opis zmian, nie działanie pluginu - sam wpis nie wymusza nowej wersji
            zm = [f for f in pliki if f.startswith(prefiks) and "/evals/" not in f
                  and f != f"{prefiks}CHANGELOG.md"]
            if not zm:
                continue
            kod, stary = git("show", f"{mb}:{prefiks}.claude-plugin/plugin.json")
            if kod != 0:
                self.zalicz()  # nowy plugin
                continue
            try:
                stara = json.loads(stary).get("version", "0.0.0")
            except Exception:
                stara = "0.0.0"
            if tuple(map(int, wersja.split("."))) > tuple(map(int, re.findall(r"\d+", stara)[:3] or [0])):
                self.zalicz()
            else:
                self.blad(f"plugin {plugin}: zmienione pliki ({len(zm)}, np. {sorted(zm)[0]}), "
                          f"a wersja nadal {wersja} (w bazie {stara}) - podnieś version w plugin.json")

    # 9
    def kopie(self):
        for kopia, oryginal in KOPIE.items():
            k, o = self.repo / kopia, self.repo / oryginal
            if not o.is_file():
                self.blad(f"brak oryginału {oryginal} (kopia {kopia})")
            elif not k.is_file() or k.read_bytes() != o.read_bytes():
                self.blad(f"kopia {kopia} różni się od {oryginal} - skopiuj oryginał i podnieś wersję pluginu z kopią")
            else:
                self.zalicz()

    # 10
    def bez_dysku_d(self):
        for wzor in ("*.tsx", "*.ts"):
            for p in self.pliki(wzor):
                if not self.rel(p).startswith("plugins/") or p.name.endswith(".d.ts"):
                    continue
                tekst = p.read_text(encoding="utf-8")
                if "kontrola-repo: dysk D celowo" in tekst:
                    self.zalicz()
                    continue
                for n, linia in enumerate(tekst.splitlines(), 1):
                    if re.search(r"(?<![A-Za-z])[Dd]:[/\\]", linia):
                        self.blad(f"{self.rel(p)}:{n}: ścieżka z dysku D - w chmurze jej nie ma; czytaj z folderu pluginu (CLAUDE_PLUGIN_ROOT)")
                        break
                else:
                    self.zalicz()

    def uruchom(self, baza=None):
        self.json_poprawny()
        wersje = self.marketplace()
        self.skille(wersje)
        self.changelog(wersje)
        self.hooki()
        self.python()
        self.kopie()
        self.bez_dysku_d()
        if baza:
            self.wersje_podniesione(baza, wersje)
        for u in self.uwagi:
            print(f"UWAGA: {u}")
        for b in self.bledy:
            print(f"BŁĄD: {b}")
        print(f"Kontrola repo: {self.ok} sprawdzeń OK, {len(self.bledy)} błędów")
        return 1 if self.bledy else 0


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    a = sys.argv[1:]
    baza = a[a.index("--baza") + 1] if "--baza" in a else None
    repo = a[a.index("--repo") + 1] if "--repo" in a else Path(__file__).resolve().parent.parent
    return Kontrola(repo).uruchom(baza)


if __name__ == "__main__":
    sys.exit(main())
