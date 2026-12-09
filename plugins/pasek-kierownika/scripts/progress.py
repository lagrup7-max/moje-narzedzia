"""progress.py: postep zadan w tle (pobieranie, przetwarzanie partii plikow).

Uruchamianie: python -I <folder pluginu>/scripts/progress.py <komenda> [opcje]
(dawniej też w panel-postepu, usuniętym 10.12.2026)

  odczyt  (domyslnie)  jeden odczyt zadan, potem powrot do wiersza polecen              (/progress)
  live                 to samo na zywo, odswiezane co 30 s; Ctrl+C zamyka              (/progress-live)
  dodaj   --id ID [--nazwa ...] [miary]   tylko dla Claude: dodaje albo poprawia zadanie (SKILL.md)
  usun    --id ID | --zakonczone          tylko dla Claude: porzadki
  kontekst [--claude T ...|--bez-claude]
                       tylko dla Claude: zadania Claude z harmonogramu (kontekst.json)

Co skrypt pokazuje bez zadnej rejestracji (wykrywanie samoczynne):
  - blokady *.lock / *.pid z zywym PID w folderze projektu (+ log o tej samej nazwie),
  - logi *.log zmienione w ostatnich 2 h (licznik "N/M" albo "N z M" odczytany sam),
  - programy uruchomione z folderu projektu (python, node, yt-dlp, ffmpeg...),
  - sesje Claude i Codex z tego folderu: ich plan, polecenia w tle i praca w tle, ktora uruchomily
    (po nazwach logu/blokady/skryptu w ich poleceniach przed startem), z transkrypcji
    (~/.claude/projects, ~/.codex/sessions); biezaca sesja (CLAUDE_CODE_SESSION_ID) na gorze.
Odczyt pokazuje stan teraz: zakonczone zadania i sesje bez pracy znikaja 2 h po ostatniej zmianie.
Zadania zapisane w _robocze/postep/zadania.json (komenda dodaj) maja pierwszenstwo: dokladne
"lacznie", rozmiar folderu, wlasne wyrazenia regularne.

Projekt: --projekt KATALOG; domyslnie najblizszy folder w gore od biezacego, ktory ma
_robocze/postep/zadania.json albo STAN.md (gdy zadnego nie ma: biezacy).
"""
import argparse
import calendar
import collections
import ctypes
import fnmatch
import json
import os
import re
import shutil
import subprocess
import sys
import textwrap
import time
from pathlib import Path

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

KOLOR = sys.stdout.isatty()
if KOLOR and os.name == "nt":
    os.system("")  # wlacza sekwencje ANSI w konsoli Windows

BEZ_OKNA = 0x08000000 if os.name == "nt" else 0
ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
SCIEZKA_WIN = re.compile(r"[A-Za-z]:[\\/](?:[^\s\\/\"']+[\\/])+")
# pliki w trakcie pobierania albo czesci przed scaleniem (yt-dlp, przegladarki)
CZESCIOWE = re.compile(
    r"\.part(?![a-z])|\.ytdl$|\.te?mp$|\.crdownload$|\.download$|\.f\d+\.\w+$|\.f(?:hls|dash|http)[^.]*\.\w+$",
    re.I)
DOMYSLNE_BLEDY = r"(?i)^error\b|\berror:|traceback \(most recent|\bexception\b|\bbłąd\b|\bfailed\b"
KONCOWE = ("GOTOWE", "PRZERWANE", "ZAKONCZONE")
ODSWIEZANIE = 30  # sekundy, widok live
POLA_DODAJ = ["nazwa", "folder", "wzorzec", "pomijaj", "razem", "log", "regex_postep", "regex_zrobione",
              "regex_razem", "regex_bledow", "regex_konca", "regex_startu", "plik_postepu", "pid", "lock",
              "proces", "zawieszenie_min", "jednostka"]

# wykrywanie samoczynne
OKNO_LOGOW = 2 * 3600         # logi zmienione w tym oknie
OKNO_SESJI = 6 * 3600         # sesje Claude/Codex aktywne w tym oknie
OKNO_ZAKONCZONYCH = 2 * 3600  # zakonczone zadania i sesje bez pracy znikaja z odczytu po tym czasie
AUTO_START = r"(?i)^\s*(?:=+\s*)?(?:start|uruchomienie|początek)\b"
AUTO_KONIEC = r"(?i)^\s*(?:=+\s*)?(?:koniec|gotowe|zakończono|finished)\b"
# licznik "68/279", "68 z 279", "3 of 10"; sciezki, adresy, daty i godziny usuwane wczesniej
PARA = re.compile(r"(?<![\w/.:,-])(\d{1,6})\s*(?:/|\bz\b|\bof\b)\s*(\d{1,6})(?![\w/.:,%-])")
SMIECI_PARY = re.compile(r"https?://\S+|[A-Za-z]:[\\/]\S*|\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}(?::\d{2})?|\d+[.,]\d+")
CZAS_STARTU = re.compile(r"(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2}(?::\d{2})?)")
SLOWO_PRZED = re.compile(r"(?<![\w:])([A-Za-zżźćńółęąśŻŹĆĄŚĘŁÓŃ]{3,})\s+$")
BEZ_PARY = re.compile(r"(?i)\bretr(?:y|ying|ies)\b|\battempt")  # "Retrying fragment 75 (10/10)" to nie postep
OGOLNE_SLOWA = {"pobieranie", "download", "downloads", "log", "logs", "wideo", "video", "pliki", "files",
                "praca", "zadanie", "task", "batch", "partia", "skrypt", "script", "python", "tools"}
POWLOKI = {"claude.exe", "cmd.exe", "bash.exe", "sh.exe", "powershell.exe", "pwsh.exe", "conhost.exe",
           "chatgpt.exe", "codex.exe", "node_repl.exe", "chrome-native-host.exe", "git.exe", "chcp.com",
           "timeout.exe", "windowsterminal.exe", "openconsole.exe", "explorer.exe", "code.exe"}
# te same nazwy bez .exe/.com - na Linuksie (chmura) powloka to "sh"/"bash", nie "sh.exe"
POWLOKI_NAZWY = {re.sub(r"\.(exe|com)$", "", n) for n in POWLOKI} | {"dash", "zsh"}


# ---------- formatowanie ----------

def k(tekst, kod):
    return f"\x1b[{kod}m{tekst}\x1b[0m" if KOLOR else tekst


def liczba(x, miejsca=1):
    return f"{x:,.{miejsca}f}".replace(",", " ").replace(".", ",")


def rozmiar(b):
    b = float(b)
    for j in ("B", "KB", "MB", "GB", "TB"):
        if abs(b) < 1024 or j == "TB":
            return f"{liczba(b, 0 if j in ('B', 'KB') else 1)} {j}"
        b /= 1024


def czas(s):
    s = int(max(0, s))
    if s < 60:
        return f"{s} s"
    m = s // 60
    if m < 60:
        return f"{m} min"
    h, m = divmod(m, 60)
    if h < 48:
        return f"{h} h {m} min" if m else f"{h} h"
    d, h = divmod(h, 24)
    return f"{d} d {h} h"


def godzina(t):
    lt = time.localtime(t)
    if time.strftime("%Y%m%d", lt) == time.strftime("%Y%m%d"):
        return time.strftime("%H:%M", lt)
    return time.strftime("%d.%m %H:%M", lt)


def przytnij(tekst, szer):
    tekst = tekst.replace("\t", " ")
    return tekst if len(tekst) <= szer else tekst[:max(1, szer - 1)] + "…"


def pasek(ulamek, szer=30):
    ulamek = min(1.0, max(0.0, ulamek))
    pelne = int(round(ulamek * szer))
    return "█" * pelne + "░" * (szer - pelne)


def zawin(tekst, szer, wciecie="  • ", dalej=None):
    return textwrap.wrap(tekst, width=max(30, szer), initial_indent=wciecie,
                         subsequent_indent=dalej if dalej is not None else " " * len(wciecie)) or [wciecie.rstrip()]


def odmiana(n, jeden, kilka, wiele):
    if n == 1:
        return jeden
    return kilka if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else wiele


# ---------- pliki projektu ----------

def katalog_postepu(projekt):
    return projekt / "_robocze" / "postep"


def wczytaj_json(p, domyslne):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return domyslne


def zapisz_json(p, dane):
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(dane, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)


def wczytaj_zadania(projekt):
    return wczytaj_json(katalog_postepu(projekt) / "zadania.json", {"zadania": []}).get("zadania", [])


def sciezka(projekt, p):
    if not p:
        return None
    p = Path(os.path.expandvars(str(p)))
    return p if p.is_absolute() else projekt / p


def klucz_sciezki(p):
    return os.path.normcase(os.path.abspath(str(p)))


def wzgledna(p, projekt):
    try:
        return str(Path(p).relative_to(projekt))
    except ValueError:
        return str(p)


def w_projekcie(p, projekt):
    try:
        Path(p).resolve().relative_to(projekt)
        return True
    except (ValueError, OSError, RuntimeError):
        return False


# ---------- procesy ----------

def pid_zyje(pid):
    try:
        pid = int(pid)
    except (TypeError, ValueError):
        return False
    if os.name == "nt":
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.OpenProcess.restype = ctypes.c_void_p
        k32.GetExitCodeProcess.argtypes = (ctypes.c_void_p, ctypes.POINTER(ctypes.c_ulong))
        k32.CloseHandle.argtypes = (ctypes.c_void_p,)
        h = k32.OpenProcess(0x1000, False, pid)
        if not h:
            return ctypes.get_last_error() == 5  # brak dostepu = proces istnieje
        kod = ctypes.c_ulong()
        ok = k32.GetExitCodeProcess(h, ctypes.byref(kod))
        k32.CloseHandle(h)
        return bool(ok) and kod.value == 259
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except OSError:
        return False


def lista_procesow():
    """[{pid, ppid, start, cl}] wszystkich procesow; jedno wywolanie na odswiezenie. None = nie udalo sie."""
    try:
        if os.name == "nt":
            ps = ("[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process | ForEach-Object { "
                  "$s = ''; if ($_.CreationDate) { $s = $_.CreationDate.ToString('s') }; "
                  "$c = \"$($_.CommandLine)\" -replace '[\\r\\n\\t]+', ' '; "
                  "\"$($_.ProcessId)`t$($_.ParentProcessId)`t$s`t$c\" }")
            r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps],
                               capture_output=True, timeout=40, creationflags=BEZ_OKNA)
        else:
            r = subprocess.run(["ps", "-eo", "pid=,ppid=,lstart=,args="], capture_output=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return None
    wynik = []
    for linia in r.stdout.decode("utf-8", "replace").splitlines():
        if os.name == "nt":
            cz = linia.rstrip("\r").split("\t", 3)
            if len(cz) < 4:
                continue
            pid, ppid, start, cl = cz
        else:
            cz = linia.split(None, 7)
            if len(cz) < 8:
                continue
            pid, ppid, start, cl = cz[0], cz[1], "", cz[7]
        if not pid.strip().isdigit() or "progress.py" in cl or "Get-CimInstance Win32_Process" in cl:
            continue
        try:
            t = time.mktime(time.strptime(start, "%Y-%m-%dT%H:%M:%S")) if start else None
        except ValueError:
            t = None
        wynik.append({"pid": int(pid), "ppid": int(ppid) if ppid.strip().isdigit() else 0, "start": t,
                      "cl": cl.strip()})
    return wynik


def program(cl):
    """Nazwa pliku programu z linii polecen, malymi literami."""
    cl = cl.strip()
    pierwszy = cl[1:].split('"', 1)[0] if cl.startswith('"') else cl.split(" ", 1)[0]
    return os.path.basename(pierwszy).lower()


def krotkie_polecenie(cl):
    """'C:\\...\\python.exe -I -u tools/x.py pobierz' -> 'python -I -u tools/x.py pobierz'."""
    cl = cl.strip()
    if cl.startswith('"'):
        pierwszy, _, reszta = cl[1:].partition('"')
    else:
        pierwszy, _, reszta = cl.partition(" ")
    nazwa = re.sub(r"(?i)\.exe$", "", os.path.basename(pierwszy))
    reszta = SCIEZKA_WIN.sub("…\\\\", reszta.strip())
    return f"{nazwa} {reszta}".strip()


def procesy_projektu(projekt, procesy):
    """Programy robocze (nie powloki), ktorych linia polecen albo przodka (do 5 poziomow) wskazuje projekt."""
    if not procesy:
        return {}
    wz = re.compile(re.escape(str(projekt).replace("\\", "/").lower()) + r"(?=[/\"'\s]|$)")
    po_pid = {p["pid"]: p for p in procesy}
    wynik = {}
    for p in procesy:
        if not p["cl"] or re.sub(r"\.(exe|com)$", "", program(p["cl"])) in POWLOKI_NAZWY:
            continue
        q, poziom, widziane = p, 0, set()
        while q and poziom < 6 and q["pid"] not in widziane:
            widziane.add(q["pid"])
            if wz.search(q["cl"].replace("\\", "/").lower()):
                wynik[p["pid"]] = p
                break
            q, poziom = po_pid.get(q["ppid"]), poziom + 1
    return wynik


def potomkowie(pidy, procesy):
    """pidy + wszyscy ich potomkowie."""
    dzieci = collections.defaultdict(list)
    for p in procesy or []:
        dzieci[p["ppid"]].append(p["pid"])
    wynik, stos = set(), list(pidy)
    while stos:
        x = stos.pop()
        if x in wynik:
            continue
        wynik.add(x)
        stos += dzieci.get(x, [])
    return wynik


# ---------- log ----------

def dekoduj_linie(dane):
    """Linie bajtow -> tekst; kazda linia osobno (UTF-8, a gdy sie nie da: cp1250), bo logi bywaja mieszane."""
    wynik = []
    for l in dane.split(b"\n"):
        try:
            wynik.append(l.decode("utf-8"))
        except UnicodeDecodeError:
            wynik.append(l.decode("cp1250", "replace"))
    return wynik


class Log:
    """Czyta log przyrostowo i zlicza dopasowania wyrazen regularnych."""

    def __init__(self, z, projekt):
        self.p = sciezka(projekt, z.get("log"))
        rc = lambda klucz, dom=None: re.compile(z.get(klucz) or dom) if (z.get(klucz) or dom) else None
        self.re_postep = rc("regex_postep")
        self.re_zrobione = rc("regex_zrobione")
        self.re_razem = rc("regex_razem")
        self.re_bledow = rc("regex_bledow", DOMYSLNE_BLEDY)
        self.re_konca = rc("regex_konca")
        self.re_startu = rc("regex_startu")
        self.auto = bool(z.get("auto_postep"))
        self.offset = 0
        self.zeruj()

    def zeruj(self):
        self.zrobione = 0
        self.postep = None
        self.pierwszy_postep = None
        self.linia_postepu = ""
        self.razem = None
        self.bledy = 0
        self.ostatni_blad = ""
        self.koniec = False
        self.t_startu = None
        self.pary = collections.Counter()  # tryb auto: ile razy wystapilo "lacznie" M
        self.pary_ost = {}                 # M -> (N, linia) ostatnie
        self.pary_pierw = {}               # M -> N pierwsze po starcie

    def czytaj(self):
        if not self.p or not self.p.is_file():
            return
        rozm = self.p.stat().st_size
        if rozm < self.offset:  # log nadpisany od nowa
            self.offset = 0
            self.zeruj()
        if rozm == self.offset:
            return
        with open(self.p, "rb") as f:
            f.seek(self.offset)
            dane = f.read()
        kon = dane.rfind(b"\n")
        if kon < 0:
            return
        self.offset += kon + 1
        for linia in dekoduj_linie(dane[:kon]):
            linia = ANSI.sub("", linia.rstrip("\r").split("\r")[-1])  # paski postepu nadpisywane przez \r
            if not linia.strip():
                continue
            if self.re_startu and self.re_startu.search(linia):
                self.zeruj()
                m = CZAS_STARTU.search(linia)
                if m:
                    try:
                        self.t_startu = time.mktime(time.strptime(
                            f"{m.group(1)} {m.group(2)}", "%Y-%m-%d %H:%M:%S" if m.group(2).count(":") == 2
                            else "%Y-%m-%d %H:%M"))
                    except ValueError:
                        pass
            if self.re_zrobione and self.re_zrobione.search(linia):
                self.zrobione += 1
            if self.re_postep:
                m = self.re_postep.search(linia)
                if m:
                    g = m.groupdict() or {}
                    gr = m.groups()
                    zr = g.get("zrobione") or (gr[0] if gr else None)
                    ra = g.get("razem") or (gr[1] if len(gr) > 1 else None)
                    try:
                        self.postep = (int(re.sub(r"\D", "", zr)), int(re.sub(r"\D", "", ra)) if ra else None)
                        self.pierwszy_postep = self.pierwszy_postep or self.postep
                        self.linia_postepu = linia.strip()
                    except (TypeError, ValueError):
                        pass
            elif self.auto:
                self.para_auto(linia)
            if self.re_razem:
                m = self.re_razem.search(linia)
                if m and m.groups():
                    try:
                        self.razem = int(re.sub(r"\D", "", m.group(1)))
                    except ValueError:
                        pass
            if self.re_bledow and self.re_bledow.search(linia):
                self.bledy += 1
                self.ostatni_blad = linia.strip()
            if self.re_konca and self.re_konca.search(linia):
                self.koniec = True
        if self.auto and not self.re_postep:
            self.wybierz_pare()

    def para_auto(self, linia):
        if BEZ_PARY.search(linia):
            return
        czysta = SMIECI_PARY.sub(" ", linia)
        for m in PARA.finditer(czysta):
            a, b = int(m.group(1)), int(m.group(2))
            if b < 2 or a > b:
                continue
            self.pary[b] += 1
            jedn = SLOWO_PRZED.search(czysta[:m.start()])
            jedn = jedn.group(1).lower() if jedn else jednostka_z_rozszerzenia(czysta[m.end():])
            self.pary_ost[b] = (a, linia.strip(), jedn)
            self.pary_pierw.setdefault(b, a)

    def wybierz_pare(self):
        """Najczestsze "lacznie" (remis: wieksze) wygrywa; pojedyncze trafienie to przypadek."""
        if not self.pary:
            return
        b = max(self.pary, key=lambda x: (self.pary[x], x))
        if self.pary[b] < 2:
            return
        a, linia, jedn = self.pary_ost[b]
        self.postep = (a, b)
        self.pierwszy_postep = (self.pary_pierw[b], b)
        self.linia_postepu = linia
        self.jednostka = jedn

    def ostatnia_linia(self):
        return ostatnia_linia_pliku(self.p)


ROZSZERZENIA = [(re.compile(r"(?i)\.(?:mp4|mkv|webm|mov|avi|m4v)\b"), "wideo"),
                (re.compile(r"(?i)\.(?:mp3|m4a|wav|ogg|opus|flac)\b"), "nagr."),
                (re.compile(r"(?i)\.pdf\b"), "PDF")]


def jednostka_z_rozszerzenia(tekst):
    """'… 08_lekcja.mp4: 72 bloków' -> 'wideo' (gdy przed licznikiem nie ma slowa)."""
    for wz, jedn in ROZSZERZENIA:
        if wz.search(tekst[:200]):
            return jedn
    return None


def ostatnia_linia_pliku(p):
    if not p or not p.is_file():
        return ""
    try:
        with open(p, "rb") as f:
            f.seek(max(0, p.stat().st_size - 8192))
            dane = f.read()
    except OSError:
        return ""
    for linia in reversed(dekoduj_linie(dane)):
        kawalki = [c for c in linia.split("\r") if c.strip()]
        if kawalki:
            return SCIEZKA_WIN.sub("…\\\\", ANSI.sub("", kawalki[-1]).strip())
    return ""


# _robocze/postep nie jest pomijany: skrypty pisza tam swoje logi i blokady (np. transkrypcja.log)
POMIJANE_KATALOGI = {"node_modules", "_archiwum", "__pycache__", "venv", ".venv", "site-packages"}


def pliki_robocze(projekt, teraz):
    """Jedno przejscie po projekcie: logi zmienione w OKNO_LOGOW i wszystkie blokady (*.lock, *.pid)."""
    logi, blokady = [], []
    for root, dirs, pliki in os.walk(projekt):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in POMIJANE_KATALOGI]
        for f in pliki:
            fl = f.lower()
            if not fl.endswith((".log", ".lock", ".pid")):
                continue
            p = Path(root) / f
            try:
                t = p.stat().st_mtime
            except OSError:
                continue
            if fl.endswith(".log"):
                if teraz - t <= OKNO_LOGOW:
                    logi.append((t, p))
            else:
                blokady.append((t, p))
    return sorted(logi, reverse=True), sorted(blokady, reverse=True)


def pid_z_pliku(p):
    try:
        return int(re.findall(r"\d+", p.read_text(errors="replace"))[0])
    except (IndexError, OSError, ValueError):
        return None


def nazwa_z_pliku(stem):
    cz = [c for c in re.split(r"[_\-.]+", stem) if c]
    if len(cz) >= 2:
        return f"{cz[0]}: {' '.join(cz[1:])}"
    return stem[:1].upper() + stem[1:]


def slowa_kluczowe(stem):
    return [s for s in re.split(r"[_\-. ]+", stem.lower()) if len(s) >= 4 and s not in OGOLNE_SLOWA
            and not s.isdigit()]


# ---------- folder ----------

def stan_folderu(p, wzorce, pomijaj):
    n, bajty, najnowszy, czasy = 0, 0, 0.0, []
    if not p or not p.is_dir():
        return None
    for root, _dirs, pliki in os.walk(p):
        for f in pliki:
            try:
                st = os.stat(os.path.join(root, f))
            except OSError:
                continue
            bajty += st.st_size
            t = max(st.st_mtime, getattr(st, "st_birthtime", st.st_ctime))
            najnowszy = max(najnowszy, t)
            if CZESCIOWE.search(f) or any(fnmatch.fnmatch(f.lower(), w.lower()) for w in pomijaj):
                continue
            if any(fnmatch.fnmatch(f.lower(), w.lower()) for w in wzorce):
                n += 1
                czasy.append(t)
    return {"n": n, "bajty": bajty, "najnowszy": najnowszy, "czasy": czasy}


def tempo_z_czasow(czasy, teraz):
    """Sztuk na sekunde z dat ukonczenia plikow: najkrotsze okno z co najmniej 3 plikami."""
    for okno in (1800, 7200, 6 * 3600):
        w_oknie = [t for t in czasy if teraz - t <= okno]
        if len(w_oknie) >= 3:
            return len(w_oknie) / max(teraz - min(w_oknie), 60)
    return None


def rozbij(tekst):
    return [w.strip() for w in re.split(r"[;,]", tekst or "") if w.strip()]


# ---------- sesje Claude i Codex z transkrypcji ----------

_SESJE = {}  # pamiec podreczna: sciezka -> ((mtime, rozmiar), wynik)
KLUCZE_CLAUDE = ('"custom-title"', '"agent-name"', "update_plan", "wrap_up", "TodoWrite", "run_in_background",
                 "in background", "task-notification", '"Agent"')
TLO_POTWIERDZONE = re.compile(r"(?i)running in background|in the background|async agent|agent launched")
# nazwy plikow (log, blokada, skrypt) w poleceniach sesji: po nich praca w tle trafia do sesji, ktora ja uruchomila
NAZWA_PLIKU = re.compile(r"(?i)(?<![\w.-])[\w.-]+\.(?:log|lock|pid|py|pyw|ps1|cmd|bat|js|mjs|sh)\b")
CZYTANIE = {"Read", "Grep", "Glob", "NotebookRead", "LS"}  # samo czytanie pliku nie znaczy, ze sesja cos uruchomila


def iso_na_epoch(ts):
    try:
        return calendar.timegm(time.strptime(str(ts)[:19], "%Y-%m-%dT%H:%M:%S"))
    except (TypeError, ValueError):
        return None


def odtworz_plan(plan, we):
    """Plan z kolejnych wywolan update_plan (items / advance / done / start)."""
    if not isinstance(we, dict):
        return plan
    if isinstance(we.get("items"), list):
        return [{"t": str(i.get("content", "")), "s": str(i.get("status", "pending"))}
                for i in we["items"] if isinstance(i, dict)]
    plan = [dict(i) for i in plan]
    if we.get("advance"):
        idx = next((n for n, i in enumerate(plan) if i["s"] == "in_progress"), None)
        if idx is not None:
            plan[idx]["s"] = "completed"
        nast = next((i for i in plan[(idx or 0):] if i["s"] == "pending"), None) or \
            next((i for i in plan if i["s"] == "pending"), None)
        if nast:
            nast["s"] = "in_progress"
    for n in we.get("done") or []:
        if isinstance(n, int) and 1 <= n <= len(plan):
            plan[n - 1]["s"] = "completed"
    st = we.get("start")
    if isinstance(st, int) and 1 <= st <= len(plan):
        plan[st - 1]["s"] = "in_progress"
    return plan


def sesja_claude(p):
    st = p.stat()
    znak = (st.st_mtime, st.st_size)
    c = _SESJE.get(str(p))
    if c and c[0] == znak:
        return c[1]
    cwd = tytul = nazwa_agenta = None
    plan, kandydaci, w_tle, koniec, widziane = [], {}, {}, set(), set()
    wzmianki = collections.defaultdict(list)  # nazwa pliku -> czasy (epoch) polecen, ktore ja zawieraly
    with open(p, encoding="utf-8", errors="replace") as f:
        for linia in f:
            if cwd is None and '"cwd"' in linia:
                m = re.search(r'"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"', linia)
                if m:
                    try:
                        cwd = json.loads(f'"{m.group(1)}"')
                    except ValueError:
                        pass
            narzedzie = '"tool_use"' in linia and NAZWA_PLIKU.search(linia)
            if not narzedzie and not any(kl in linia for kl in KLUCZE_CLAUDE):
                continue
            try:
                d = json.loads(linia)
            except ValueError:
                continue
            if not isinstance(d, dict) or d.get("isSidechain") or d.get("type") == "queue-operation":
                continue
            typ = d.get("type")
            if typ == "custom-title":
                tytul = d.get("customTitle") or tytul
                continue
            if typ == "agent-name":
                nazwa_agenta = d.get("agentName") or nazwa_agenta
                continue
            tresc = (d.get("message") or {}).get("content")
            if isinstance(tresc, str):
                tresc = [{"type": "text", "text": tresc}]
            if not isinstance(tresc, list):
                continue
            for c in tresc:
                if not isinstance(c, dict):
                    continue
                rodzaj = c.get("type")
                if rodzaj == "tool_use":
                    # A1: wywolania tylko z rekordow assistant i kazde raz (api-request-blob powtarza tool_use,
                    # wtedy advance liczylby sie podwojnie)
                    if typ != "assistant" or c.get("id") in widziane:
                        continue
                    widziane.add(c.get("id"))
                    n, we = c.get("name") or "", c.get("input") or {}
                    t_wz = iso_na_epoch(d.get("timestamp"))
                    if narzedzie and t_wz and n not in CZYTANIE:
                        for nazwa in set(NAZWA_PLIKU.findall(json.dumps(we, ensure_ascii=False))):
                            wzmianki[nazwa.lower()].append(t_wz)
                    if n.endswith("update_plan"):
                        plan = odtworz_plan(plan, we)
                    elif n.endswith("__wrap_up"):
                        plan = [dict(i, s="completed") for i in plan]
                    elif n == "TodoWrite" and isinstance(we.get("todos"), list):
                        plan = [{"t": str(t.get("content", "")), "s": str(t.get("status", "pending"))}
                                for t in we["todos"] if isinstance(t, dict)]
                    if isinstance(we, dict) and (we.get("run_in_background") or n == "Agent"):
                        kandydaci[c.get("id")] = {"opis": str(we.get("description") or n), "narzedzie": n,
                                                  "polecenie": str(we.get("command") or "")}
                elif rodzaj == "tool_result":
                    tid = c.get("tool_use_id")
                    if tid in kandydaci:
                        t = c.get("content")
                        if isinstance(t, list):
                            t = " ".join(str(x.get("text", "")) for x in t if isinstance(x, dict))
                        if TLO_POTWIERDZONE.search(str(t or "")[:500]):
                            w_tle[tid] = kandydaci[tid]
                elif rodzaj == "text" and "<task-notification>" in (c.get("text") or ""):
                    koniec.update(re.findall(r"<tool-use-id>([^<]+)</tool-use-id>", c["text"]))
    wynik = {"rodzaj": "Claude", "id": p.stem, "cwd": cwd, "tytul": tytul or nazwa_agenta, "plan": plan,
             "w_tle": [t for tid, t in w_tle.items() if tid not in koniec], "czas": st.st_mtime,
             "wzmianki": dict(wzmianki)}
    _SESJE[str(p)] = (znak, wynik)
    return wynik


def sesje_claude(projekt, teraz, od=None):
    """Sesje Claude z tego folderu zmienione po `od` (domyslnie: w OKNO_SESJI)."""
    od = teraz - OKNO_SESJI if od is None else od
    baza = Path.home() / ".claude" / "projects"
    slug = re.sub(r"[^A-Za-z0-9]", "-", str(projekt))
    wynik = []
    try:
        katalogi = [d for d in baza.iterdir() if d.is_dir() and (d.name == slug or d.name.startswith(slug + "-"))]
    except OSError:
        return []
    for kat in katalogi:
        for p in kat.glob("*.jsonl"):
            try:
                if p.stat().st_mtime < od:
                    continue
            except OSError:
                continue
            if (kat / f"{p.stem}.desktop-released.json").exists():  # sesja usunieta w aplikacji
                continue
            try:
                s = sesja_claude(p)
            except OSError:
                continue
            if s["cwd"] and not w_projekcie(s["cwd"], projekt):
                continue
            wynik.append(s)
    return wynik


def sesje_codex(projekt, teraz, od=None):
    """Sesje Codex z tego folderu zmienione po `od` (domyslnie: w OKNO_SESJI)."""
    od = teraz - OKNO_SESJI if od is None else od
    baza = Path.home() / ".codex" / "sessions"
    if not baza.is_dir():
        return []
    pliki = set()
    for dni in range(0, min(7, int((teraz - od) // 86400) + 2)):
        kat = baza / time.strftime("%Y/%m/%d", time.localtime(teraz - dni * 86400))
        pliki.update(kat.glob("rollout-*.jsonl"))
    nazwy = {}
    indeks = Path.home() / ".codex" / "session_index.jsonl"
    wynik = []
    for p in pliki:
        try:
            st = p.stat()
        except OSError:
            continue
        if st.st_mtime < od:
            continue
        znak = (st.st_mtime, st.st_size)
        c = _SESJE.get(str(p))
        if c and c[0] == znak:
            s = c[1]
        else:
            s = {"rodzaj": "Codex", "id": None, "cwd": None, "tytul": None, "plan": [], "w_tle": [],
                 "czas": st.st_mtime, "wzmianki": {}}
            try:
                with open(p, encoding="utf-8", errors="replace") as f:
                    for n, linia in enumerate(f):
                        wywolanie = '"function_call"' in linia
                        if n == 0 or (wywolanie and ('"update_plan"' in linia or NAZWA_PLIKU.search(linia))):
                            try:
                                d = json.loads(linia)
                            except ValueError:
                                continue
                            pl = d.get("payload") or {}
                            if wywolanie and pl.get("name") != "update_plan":
                                t_wz = iso_na_epoch(d.get("timestamp"))
                                for nazwa in set(NAZWA_PLIKU.findall(str(pl.get("arguments") or ""))):
                                    if t_wz:
                                        s["wzmianki"].setdefault(nazwa.lower(), []).append(t_wz)
                            if d.get("type") == "session_meta":
                                s["cwd"], s["id"] = pl.get("cwd"), pl.get("id")
                            elif pl.get("name") == "update_plan":
                                try:
                                    a = json.loads(pl.get("arguments") or "{}")
                                except ValueError:
                                    continue
                                s["plan"] = [{"t": str(i.get("step", "")), "s": str(i.get("status", "pending"))}
                                             for i in a.get("plan", []) if isinstance(i, dict)]
                        elif n == 0:
                            break
            except OSError:
                continue
            _SESJE[str(p)] = (znak, s)
        if not s["cwd"] or not w_projekcie(s["cwd"], projekt):
            continue
        wynik.append(s)
    if wynik and indeks.is_file():
        try:
            for linia in indeks.read_text(encoding="utf-8", errors="replace").splitlines():
                try:
                    d = json.loads(linia)
                except ValueError:
                    continue
                if d.get("thread_name"):
                    nazwy[d.get("id")] = d["thread_name"]
        except OSError:
            pass
        for s in wynik:
            s["tytul"] = nazwy.get(s["id"]) or s["tytul"]
    return wynik


def bez_cudzyslowow(x):
    return re.sub(r"\s+", " ", re.sub(r"[\"'\\`]", "", x.lower())).strip()


def zywe_tlo(s, procesy, teraz):
    """Polecenia w tle sesji bez powiadomienia o koncu, sprawdzone z lista procesow.
    Bash: polecenie widac w linii polecen powloki (eval '...'), wiec da sie potwierdzic, ze dziala.
    PowerShell i subagenci: polecenia nie widac; pokazujemy je tylko, gdy sesja byla aktywna w ostatniej godzinie."""
    if procesy is None:
        return [(t["opis"], "?", t.get("polecenie", "")) for t in s["w_tle"]]
    linie = [bez_cudzyslowow(p["cl"]) for p in procesy if p["cl"]]
    wynik = []
    for t in s["w_tle"]:
        pol = bez_cudzyslowow(t.get("polecenie", ""))[:120]
        if t.get("narzedzie") == "Bash" and pol:
            if any(pol in l for l in linie):
                wynik.append((t["opis"], "działa", t.get("polecenie", "")))
        elif teraz - s["czas"] < 3600:
            wynik.append((t["opis"], "?", t.get("polecenie", "")))
    return wynik


def ta_sesja_id():
    """Id sesji, z ktorej uruchomiono skrypt (Claude: CLAUDE_CODE_SESSION_ID); w terminalu brak."""
    for zm in ("CLAUDE_CODE_SESSION_ID", "CODEX_THREAD_ID", "CODEX_SESSION_ID"):
        if os.environ.get(zm):
            return os.environ[zm]
    return None


def kto_uruchomil(el, sesje):
    """Sesja, ktora jako ostatnia przed startem pracy (do 24 h wczesniej, 5 min tolerancji) wymienila
    w poleceniu jej log albo blokade; gdy takiej nie ma: skrypt programu. Wzmianki po starcie (np. podglad
    logu z innej sesji) sie nie licza."""
    t0 = el.get("t0")
    if not t0:
        return None
    for klucze in (el["mocne"], el["slabe"]):
        najlepsza, kiedy_ = None, 0
        for s in sesje:
            wz = s.get("wzmianki") or {}
            czasy = [t for n in klucze for t in wz.get(n, ()) if t0 - 86400 <= t <= t0 + 300]
            if czasy and max(czasy) > kiedy_:
                najlepsza, kiedy_ = s, max(czasy)
        if najlepsza:
            return najlepsza
    return None


def sesje_projektu(projekt, teraz, procesy=None, do_powiazania=()):
    """Sesje Claude i Codex z tego folderu, o ktorych jest co powiedziec: biezaca, z praca w tle (takze starsze
    niz OKNO_SESJI, gdy ich praca dalej trwa), z otwartym planem (OKNO_SESJI) i zakonczone w ostatnich
    OKNO_ZAKONCZONYCH. Zwraca (sesje, liczba pominietych zakonczonych)."""
    od = teraz - OKNO_SESJI
    starty = [el["t0"] for el in do_powiazania if el.get("t0")]
    if starty:
        od = min(od, min(starty) - 1800)  # sesja, ktora uruchomila prace, byla aktywna najpozniej przy starcie
    ta = ta_sesja_id()
    wszystkie = [dict(s, powiazane=[], ta=bool(ta and s["id"] == ta))
                 for s in sesje_claude(projekt, teraz, od) + sesje_codex(projekt, teraz, od)]
    for el in do_powiazania:
        s = kto_uruchomil(el, wszystkie)
        if s:
            s["powiazane"].append(el)
            cel = el.get("w") if el.get("w") is not None else el.get("p")
            cel["sesja"] = {"tytul": s["tytul"] or f"sesja {str(s['id'] or '')[:8]}", "rodzaj": s["rodzaj"],
                            "ta": s["ta"]}
    wynik, pominiete = [], 0
    for s in wszystkie:
        klucze = set()
        for el in s["powiazane"]:
            klucze |= el["mocne"] | el["slabe"]
        # polecenie w tle, ktore jest juz pokazane jako powiazane zadanie, nie idzie drugi raz
        s["tlo"] = [t for t in (zywe_tlo(s, procesy, teraz) if s["w_tle"] else [])
                    if not any(kl in t[2].lower() for kl in klucze)]
        otwarte = [i for i in s["plan"] if i["s"] != "completed"]
        praca = s["ta"] or s["powiazane"] or s["tlo"]
        if not praca and teraz - s["czas"] > OKNO_SESJI:
            continue  # starsza sesja wczytana tylko po to, zeby sprawdzic, czy uruchomila prace w tle
        if s["rodzaj"] == "Codex" and not praca and not otwarte and (not s["tytul"] or s["tytul"].startswith("Guardian")):
            continue
        if not praca and not otwarte:
            if not s["tytul"]:
                continue
            if teraz - s["czas"] > OKNO_ZAKONCZONYCH:
                pominiete += 1
                continue
        wynik.append(s)
    wynik.sort(key=lambda s: (not s["ta"], not (s["powiazane"] or s["tlo"]),
                              all(i["s"] == "completed" for i in s["plan"]), -s["czas"]))
    return wynik[:8], pominiete + max(0, len(wynik) - 8)


# ---------- ocena zadania ----------

class Obserwator:
    def __init__(self, projekt):
        self.projekt = projekt
        self.logi = {}
        self.bajty = collections.defaultdict(lambda: collections.deque(maxlen=40))
        self.p_stan = katalog_postepu(projekt) / "stan.json"
        self.stan = wczytaj_json(self.p_stan, {})
        self.programy = []   # programy z folderu projektu bez licznika (nie przypisane do zadania)
        self.sesje = []
        self.sesje_pominiete = 0
        self.procesy_ok = True

    def log(self, z):
        klucz = json.dumps(z, sort_keys=True, ensure_ascii=False)
        if z["id"] not in self.logi or self.logi[z["id"]][0] != klucz:
            self.logi[z["id"]] = (klucz, Log(z, self.projekt))
        return self.logi[z["id"]][1]

    def ocen(self, z, procesy, teraz):
        w = {"id": z["id"], "nazwa": z.get("nazwa") or z["id"], "jednostka": z.get("jednostka") or "szt.",
             "zrobione": None, "razem": z.get("razem"), "tempo": None, "bajty": None, "tempo_bajtow": None,
             "proces": None, "bledy": 0, "ostatni_blad": "", "teraz": "", "uwagi": [], "auto": bool(z.get("auto")),
             "_log": z.get("log"), "_lock": z.get("lock"), "t_startu": None}
        sygnaly = []          # czasy ostatniej aktywnosci
        gotowe_znacznik = False
        tempo_logu = None

        # 1) plik postepu zapisywany przez skrypt
        pp = sciezka(self.projekt, z.get("plik_postepu"))
        if pp:
            d = wczytaj_json(pp, None) if pp.is_file() else None
            if d is None:
                w["uwagi"].append("brak pliku postępu" if not pp.is_file() else "plik postępu nieczytelny")
            else:
                sygnaly.append(pp.stat().st_mtime)
                try:
                    w["zrobione"] = int(d.get("zrobione", d.get("done")))
                except (TypeError, ValueError):
                    w["uwagi"].append("plik postępu bez pola 'zrobione'")
                w["razem"] = w["razem"] or d.get("razem", d.get("total"))
                w["teraz"] = str(d.get("teraz", d.get("opis", d.get("current", ""))) or "")
                w["bledy"] = int(d.get("bledy", d.get("errors", 0)) or 0)
                status = str(d.get("status", "")).lower()
                gotowe_znacznik = status in ("gotowe", "done", "ok", "koniec", "zakonczone", "finished")
                if status in ("blad", "błąd", "error", "przerwane", "failed"):
                    w["uwagi"].append("skrypt zgłosił błąd")

        # 2) log
        if z.get("log"):
            lg = self.log(z)
            lg.czytaj()
            if lg.p and lg.p.is_file():
                st = lg.p.stat()
                sygnaly.append(st.st_mtime)
                w["rozmiar_logu"] = st.st_size
                w["teraz"] = w["teraz"] or lg.linia_postepu or lg.ostatnia_linia()
            else:
                w["uwagi"].append("brak pliku logu")
            if w["zrobione"] is None:
                if lg.postep:
                    w["zrobione"] = lg.postep[0]
                    w["razem"] = w["razem"] or lg.postep[1]
                elif lg.re_zrobione:
                    w["zrobione"] = lg.zrobione
            if z.get("auto") and getattr(lg, "jednostka", None) and not z.get("jednostka"):
                w["jednostka"] = lg.jednostka
            w["razem"] = w["razem"] or lg.razem
            w["bledy"] += lg.bledy
            w["ostatni_blad"] = lg.ostatni_blad
            gotowe_znacznik = gotowe_znacznik or lg.koniec
            # tempo z logu: od pierwszego licznika po starcie do ostatniego
            t_start = lg.t_startu
            if t_start is None and z.get("lock"):
                pl = sciezka(self.projekt, z["lock"])
                if pl.is_file():
                    stl = pl.stat()
                    t_start = getattr(stl, "st_birthtime", stl.st_ctime)
            w["t_startu"] = t_start
            if lg.postep and lg.pierwszy_postep and t_start and teraz - t_start > 120:
                przyrost = lg.postep[0] - lg.pierwszy_postep[0]
                if przyrost > 0:
                    tempo_logu = przyrost / (teraz - t_start)

        # 3) folder z plikami
        czasy_plikow = None
        if z.get("folder"):
            sf = stan_folderu(sciezka(self.projekt, z["folder"]), rozbij(z.get("wzorzec") or "*"),
                              rozbij(z.get("pomijaj")))
            if sf is None:
                w["uwagi"].append("brak folderu")
            else:
                w["bajty"] = sf["bajty"]
                if sf["najnowszy"]:
                    sygnaly.append(sf["najnowszy"])
                if w["zrobione"] is None:
                    w["zrobione"] = sf["n"]
                    czasy_plikow = sf["czasy"]
                dq = self.bajty[z["id"]]
                dq.append((teraz, sf["bajty"]))
                stare = [p for p in dq if teraz - p[0] <= 300]
                if len(stare) >= 2 and stare[-1][0] > stare[0][0]:
                    w["tempo_bajtow"] = (stare[-1][1] - stare[0][1]) / (stare[-1][0] - stare[0][0])

        # 4) proces
        pid = z.get("pid")
        if z.get("lock"):
            pl = sciezka(self.projekt, z["lock"])
            if pl.is_file():
                pid = pid_z_pliku(pl)
                if pid is None:
                    w["proces"] = ("?", "blokada bez PID")
            else:
                w["proces"] = (False, "brak blokady")
        if pid and not w["proces"]:
            w["proces"] = (pid_zyje(pid), f"PID {pid}")
        if z.get("proces") and not w["proces"]:
            if procesy is None:
                w["proces"] = ("?", "nie udało się sprawdzić")
            else:
                pasujace = [p["pid"] for p in procesy if z["proces"].lower() in p["cl"].lower()]
                w["proces"] = (bool(pasujace), f"PID {pasujace[0]}" if pasujace else z["proces"])
        if w["proces"] and w["proces"][0] is True:
            try:
                w["pid"] = int(re.findall(r"\d+", w["proces"][1])[0])
            except (IndexError, ValueError):
                pass

        # 5) tempo, czas do konca, zawieszenie
        s = self.stan.setdefault(z["id"], {})
        zr = w["zrobione"]
        podpis = [zr, w["bajty"], w.get("rozmiar_logu"), w["bledy"]]
        if s.get("podpis") != podpis:
            ost = max(sygnaly) if sygnaly else 0
            # czas zmiany = data ostatniej modyfikacji (log, folder), gdy jest nowsza od poprzedniej zmiany
            s["zmiana"] = ost if ost and ost > s.get("zmiana", 0) else (teraz if "podpis" in s else (ost or teraz))
            s["podpis"] = podpis
        if zr is not None and "t0" not in s:
            s["t0"], s["z0"] = teraz, zr
        tempo = tempo_z_czasow(czasy_plikow, teraz) if czasy_plikow else None
        tempo = tempo or tempo_logu
        if tempo is None and zr is not None and s.get("t0") and zr > s.get("z0", zr) and teraz - s["t0"] > 60:
            tempo = (zr - s["z0"]) / (teraz - s["t0"])
        w["tempo"] = tempo
        w["zmiana"] = s.get("zmiana", teraz)
        razem = w["razem"]
        try:
            razem = int(razem) if razem not in (None, "") else None
        except (TypeError, ValueError):
            razem = None
        w["razem"] = razem
        if zr is not None and razem and tempo and zr < razem:
            w["eta"] = (razem - zr) / tempo

        # 6) status
        bezczynnosc = teraz - w["zmiana"]
        limit = float(z.get("zawieszenie_min") or 10) * 60
        zyje = w["proces"][0] if w["proces"] else None
        if zyje is True and (z.get("auto") or not z.get("zawieszenie_min")):  # wlasny prog z dodaj wygrywa
            # proces zyje: jeden dlugi element (np. 3 h wideo do transkrypcji) to nie zawieszenie
            limit = max(limit, 45 * 60, 3 / tempo if tempo else 0)
        # znacznik konca w logu liczy sie tylko, gdy proces juz nie dziala (log moze miec wiele uruchomien)
        if (gotowe_znacznik and zyje is not True) or (razem and zr is not None and zr >= razem):
            w["status"] = "GOTOWE"
        elif zyje is False:
            # proces zniknal: przed koncem (znamy lacznie) to przerwanie, inaczej nie wiemy wiecej
            w["status"] = "PRZERWANE" if razem and zr is not None and zr < razem else "ZAKONCZONE"
        elif zyje is None and z.get("auto") and bezczynnosc > 180:
            w["status"] = "ZAKONCZONE"   # wykryty log bez procesu: od 3 min nic nie dopisuje
        elif bezczynnosc > limit:
            w["status"] = "ZAWIESZONE?"
        else:
            w["status"] = "TRWA"
        w["bezczynnosc"] = bezczynnosc
        return w

    def wykryj(self, zadania, procesy, teraz):
        """Zadania wykryte samoczynnie: blokady z zywym PID, swieze logi, programy z folderu projektu."""
        projekt = self.projekt
        zajete = set()
        for z in zadania:
            for kl in ("log", "lock", "plik_postepu"):
                p = sciezka(projekt, z.get(kl))
                if p:
                    zajete.add(klucz_sciezki(p))
        logi, blokady = pliki_robocze(projekt, teraz)
        robocze = procesy_projektu(projekt, procesy)
        auto, uzyte, rdzenie = [], set(), []

        def nowe(plik, stem):
            return {"id": "auto:" + wzgledna(plik, projekt).replace("\\", "/"), "nazwa": nazwa_z_pliku(stem),
                    "auto": True, "auto_postep": True, "zawieszenie_min": 20,
                    "regex_startu": AUTO_START, "regex_konca": AUTO_KONIEC}

        # a) blokady z zywym PID (+ log o tej samej nazwie albo zaczynajacy sie od niej)
        for _t, bl in blokady:
            if klucz_sciezki(bl) in zajete:
                continue
            pid = pid_z_pliku(bl)
            if not pid or not pid_zyje(pid):
                continue
            log = bl.with_suffix(".log")
            if not log.is_file():
                podobne = sorted(bl.parent.glob(bl.stem + "*.log"), key=lambda x: -x.stat().st_mtime)
                log = podobne[0] if podobne else None
            if log and klucz_sciezki(log) in zajete:
                continue
            z = nowe(log or bl, bl.stem)
            z["lock"] = str(bl)
            if log:
                z["log"] = str(log)
                uzyte.add(klucz_sciezki(log))
            rdzenie.append((bl.parent, bl.stem))
            auto.append(z)

        # b) logi zmienione w ostatnich 2 h
        for _t, log in logi:
            kl = klucz_sciezki(log)
            if kl in zajete or kl in uzyte:
                continue
            # starszy log tego samego zadania (np. x_1.log obok x.log z zywa blokada)
            if any(log.parent == kat and log.stem.startswith(r + "_") for kat, r in rdzenie):
                continue
            z = nowe(log, log.stem)
            z["log"] = str(log)
            for ext in (".lock", ".pid"):
                bl = log.with_suffix(ext)
                if bl.is_file() and klucz_sciezki(bl) not in zajete:
                    z["lock"] = str(bl)
                    break
            if "lock" not in z:
                slowa = slowa_kluczowe(log.stem)
                pas = [p for p in robocze.values() if any(s in p["cl"].lower() for s in slowa)]
                if pas:
                    z["pid"] = pas[0]["pid"]
            auto.append(z)
        return auto, robocze

    def do_powiazania(self, wyniki, procesy):
        """Praca w tle do przypisania sesjom: zadania, ktore pracuja, i programy bez licznika.
        mocne = nazwy logu i blokady; slabe = skrypty z linii polecen procesu i jego przodkow."""
        po_pid = {p["pid"]: p for p in procesy or []}

        def skrypty(pid):
            nazwy, q, n = set(), po_pid.get(pid), 0
            while q and n < 4:
                nazwy |= {x.lower() for x in NAZWA_PLIKU.findall(q["cl"])}
                q, n = po_pid.get(q["ppid"]), n + 1
            return nazwy

        el = []
        for w in wyniki:
            if w.get("status") not in ("TRWA", "ZAWIESZONE?"):
                continue
            mocne = {Path(x).name.lower() for x in (w.get("_log"), w.get("_lock")) if x}
            t0 = (po_pid.get(w.get("pid")) or {}).get("start") or w.get("t_startu")
            el.append({"w": w, "mocne": mocne, "slabe": skrypty(w.get("pid")) - mocne, "t0": t0})
        for p in self.programy:
            el.append({"p": p, "mocne": skrypty(p["pid"]), "slabe": set(), "t0": p.get("start")})
        return el

    def zapisz_stan(self, aktywne_id):
        self.stan = {i: v for i, v in self.stan.items() if i in aktywne_id}
        try:
            zapisz_json(self.p_stan, self.stan)
        except OSError:
            pass

    def runda(self, tylko=None):
        zadania = [z for z in wczytaj_zadania(self.projekt) if z.get("id") and (not tylko or z["id"] == tylko)]
        procesy = lista_procesow()
        self.procesy_ok = procesy is not None
        teraz = time.time()
        auto, robocze = ([], {}) if tylko else self.wykryj(zadania, procesy, teraz)
        wyniki = []
        for z in zadania + auto:
            try:
                wyniki.append(self.ocen(z, procesy, teraz))
            except Exception as e:  # jedno zepsute zadanie nie zatrzymuje reszty
                wyniki.append({"id": z["id"], "nazwa": z.get("nazwa") or z["id"], "status": "BŁĄD",
                               "auto": bool(z.get("auto")), "uwagi": [f"{type(e).__name__}: {e}"]})
        # programy z folderu projektu, ktore nie naleza do zadnego zadania (ani ich potomkowie)
        przypisane = potomkowie({w["pid"] for w in wyniki if w.get("pid")}, procesy)
        self.programy = sorted((p for pid, p in robocze.items()
                                if pid not in przypisane and robocze.get(p["ppid"]) is None),
                               key=lambda p: p["start"] or 0)
        try:
            self.sesje, self.sesje_pominiete = ([], 0) if tylko else sesje_projektu(
                self.projekt, teraz, procesy, self.do_powiazania(wyniki, procesy))
        except Exception:
            self.sesje, self.sesje_pominiete = [], 0
        ids = {z["id"] for z in zadania + auto}
        if not tylko and (zadania or auto or self.p_stan.exists()):
            self.zapisz_stan(ids)
        return wyniki


# ---------- widok ----------

KOLORY_STATUSU = {"GOTOWE": "1;32", "TRWA": "1;36", "ZAWIESZONE?": "1;33", "PRZERWANE": "1;31",
                  "ZAKONCZONE": "1;35", "BŁĄD": "1;31"}
NAZWY_STATUSU = {"ZAKONCZONE": "ZAKOŃCZONE"}


def tempo_tekst(t, jedn):
    if not t:
        return None
    if t * 60 >= 1:
        return f"{liczba(t * 60)} {jedn}/min"
    if t * 3600 >= 0.1:
        return f"{liczba(t * 3600)} {jedn}/h"
    return f"{liczba(t * 86400)} {jedn}/dobę"


def blok(w, szer):
    st = w["status"]
    nazwa_st = NAZWY_STATUSU.get(st, st)
    znacznik = " (wykryte samo)" if w.get("auto") else ""
    tytul = przytnij(w["nazwa"], szer - len(nazwa_st) - len(znacznik) - 4)
    linie = [f"{k('▶', '1')} {k(tytul, '1')}{k(znacznik, '2')}"
             f"{' ' * max(1, szer - len(tytul) - len(znacznik) - len(nazwa_st) - 2)}"
             f"{k(nazwa_st, KOLORY_STATUSU.get(st, '0'))}"]
    if st == "BŁĄD":
        linie += [f"  {k(u, '31')}" for u in w.get("uwagi", [])]
        return linie
    zr, razem, jedn = w["zrobione"], w["razem"], w["jednostka"]
    if zr is not None and razem:
        proc = 100 * zr / razem
        szer_paska = max(10, min(40, szer - 30))
        zostalo = f" · zostało {k(str(razem - zr), '1')} {jedn}" if zr < razem else ""
        linie.append(f"  {k(pasek(zr / razem, szer_paska), '32' if st == 'GOTOWE' else '36')}  "
                     f"{k(f'{zr} z {razem}', '1')} · {liczba(proc, 0)}%{zostalo}")
    elif zr is not None:
        linie.append(f"  zrobione: {k(str(zr), '1')} {jedn} (łącznie: nieznane)")
    info = []
    tt = tempo_tekst(w.get("tempo"), jedn)
    if tt:
        info.append(f"tempo {tt}")
    if w.get("eta") and st in ("TRWA", "ZAWIESZONE?"):
        info.append(f"koniec ok. {k(godzina(time.time() + w['eta']), '1')} (za {czas(w['eta'])})")
    elif st == "TRWA" and razem and zr is not None and zr < razem:
        info.append("koniec: liczę…")
    if info:
        linie.append("  " + " · ".join(info))
    info = []
    if w.get("bajty") is not None:
        b = f"folder {rozmiar(w['bajty'])}"
        if w.get("tempo_bajtow"):
            b += f" ({'+' if w['tempo_bajtow'] >= 0 else ''}{rozmiar(w['tempo_bajtow'] * 60)}/min)"
        info.append(b)
    if w.get("proces"):
        zyje, opis = w["proces"]
        info.append({True: k(f"proces działa ({opis})", "32"), False: k(f"proces nie działa ({opis})", "31")}
                    .get(zyje, k(f"proces: ? ({opis})", "33")))
    if w.get("bledy"):
        info.append(k(f"błędy {w['bledy']}", "31"))
    else:
        info.append("błędy 0")
    linie.append("  " + " · ".join(info))
    zm = (f"brak postępu od {czas(w['bezczynnosc'])}" if st == "ZAWIESZONE?"
          else f"zmiana {czas(w['bezczynnosc'])} temu")
    teraz_txt = przytnij(SCIEZKA_WIN.sub("…\\\\", w["teraz"] or "…"), max(10, szer - len(zm) - 12))
    linie.append(f"  {k(zm, '33') if st == 'ZAWIESZONE?' else zm} · teraz: {teraz_txt}")
    if w.get("bledy") and w.get("ostatni_blad"):
        linie.append(k(przytnij(f"  ostatni błąd: {SCIEZKA_WIN.sub('…', w['ostatni_blad'])}", szer), "31"))
    for u in w.get("uwagi", []):
        linie.append(k(f"  ! {u}", "33"))
    if w.get("sesja"):
        linie += zawin(f"uruchomione {opis_sesji(w['sesja'])}", szer, "  ")
    return linie


def opis_sesji(s):
    return "w tej sesji" if s.get("ta") else f"w sesji {s['rodzaj']} „{s['tytul']}”"


def krotko_o_zadaniu(w):
    """'„Transkrypcja”: 176 z 1437 wideo, zostało 1261, koniec ok. 22.11 16:30' (do linii sesji)."""
    zr, razem, jedn = w.get("zrobione"), w.get("razem"), w.get("jednostka") or "szt."
    t = f"„{w['nazwa']}”"
    if zr is not None and razem:
        t += f": {zr} z {razem} {jedn}" + (f", zostało {razem - zr}" if zr < razem else "")
    elif zr is not None:
        t += f": {zr} {jedn}"
    if w.get("status") == "ZAWIESZONE?":
        return t + f", bez zmian od {czas(w.get('bezczynnosc', 0))} (utknęło?)."
    if w.get("eta"):
        t += f", koniec ok. {godzina(time.time() + w['eta'])}"
    return t + "."


def podzial(wyniki):
    """(pracujace i bledy, zakonczone w ostatnich OKNO_ZAKONCZONYCH); starsze zakonczone znikaja z odczytu,
    takze zadania zapisane w zadania.json (pytanie brzmi: co sie dzieje teraz)."""
    glowne = [w for w in wyniki if w["status"] not in KONCOWE]
    glowne.sort(key=lambda w: not (w.get("sesja") or {}).get("ta"))  # praca tej sesji na gorze
    zakonczone = [w for w in wyniki if w["status"] in KONCOWE
                  and w.get("bezczynnosc", 0) <= OKNO_ZAKONCZONYCH]
    return glowne, zakonczone


def linia_zakonczonego(w, szer):
    zr, razem = w.get("zrobione"), w.get("razem")
    ile = f" · {zr} z {razem}" if zr is not None and razem else ""
    st = NAZWY_STATUSU.get(w["status"], w["status"])
    kiedy_t = f" · {godzina(time.time() - w.get('bezczynnosc', 0))}" if w.get("bezczynnosc") is not None else ""
    return przytnij(f"  {w['nazwa']} · {st}{ile}{kiedy_t}", szer)


def dyski(projekt, zadania):
    litery = {}
    for z in zadania:
        for klucz in ("folder", "log", "plik_postepu"):
            p = sciezka(projekt, z.get(klucz))
            if p:
                litery.setdefault(p.anchor or "/", p)
    if not litery:
        litery[projekt.anchor or "/"] = projekt
    teksty = []
    for anchor in sorted(litery):
        try:
            wolne = shutil.disk_usage(anchor).free
        except OSError:
            continue
        t = f"Dysk {anchor.rstrip(chr(92)).rstrip('/') or '/'} wolne {rozmiar(wolne)}"
        teksty.append(k(t + " (mało miejsca!)", "1;31") if wolne < 10 * 1024 ** 3 else t)
    return " · ".join(teksty)


def ekran(projekt, obs, wyniki, co=None):
    szer = max(50, min(110, shutil.get_terminal_size((100, 30)).columns - 1))
    naglowek = f"POSTĘP · {projekt.name} · {time.strftime('%H:%M:%S')}"
    if co:
        naglowek += f" · co {co} s · Ctrl+C zamyka"
    linie = [k(naglowek, "1"), ""]
    glowne, zakonczone = podzial(wyniki)
    if not glowne and not obs.programy:
        linie += ["Teraz nic nie pracuje w tle w tym folderze (sprawdzone: blokady, logi z ostatnich 2 h,",
                  "programy uruchomione z tego folderu).", ""]
    for w in glowne:
        linie += blok(w, szer) + [""]
    if zakonczone:
        linie.append(k("Zakończone w ostatnich 2 h:", "1"))
        linie += [linia_zakonczonego(w, szer) for w in zakonczone] + [""]
    linie += co_zostalo(projekt, obs, wyniki, szer)
    linie.append(dyski(projekt, wczytaj_zadania(projekt)))
    return "\n".join(linie)


def ekran_krotki(projekt, obs, wyniki):
    """Zwiezly odczyt (panel postepu): kazda informacja raz, jedna linia na pozycje (zawija okno, nie skrypt)."""
    linie = [k(f"POSTĘP · {projekt.name} · {time.strftime('%H:%M')}", "1"), ""]
    glowne, zakonczone = podzial(wyniki)
    pracuje = [w for w in glowne if w.get("status") in ("TRWA", "ZAWIESZONE?")]
    reszta = [w for w in glowne if w not in pracuje]

    # 1) teraz w tle
    if not glowne and not obs.programy:
        linie.append(k("W tle: nic nie pracuje.", "1"))
    else:
        linie.append(k("W tle:", "1"))
        for w in pracuje + reszta:
            linie.append("• " + zdanie_zadania(w))
        for p in obs.programy:
            od = f" od {godzina(p['start'])}" if p.get("start") else ""
            linie.append(f"• program „{przytnij(krotkie_polecenie(p['cl']), 70)}” działa{od} (bez licznika).")
    if not obs.procesy_ok:
        linie.append(k("! Nie udało się odczytać listy procesów: stan programów niepewny.", "33"))
    if zakonczone:
        linie.append("Zakończone w ostatnich 2 h: " + "; ".join(linia_zakonczonego(w, 200).strip() for w in zakonczone))

    # 2) sesje: tylko te z otwarta praca albo praca w tle
    otwarte = []
    for se in obs.sesje:
        plan = [i for i in se["plan"] if i["s"] != "completed"]
        if not plan and not se["tlo"] and not se.get("powiazane"):
            continue
        tytul = se["tytul"] or f"sesja {str(se['id'] or '')[:8]}"
        kto = "ta sesja" if se.get("ta") else f"{se['rodzaj']}, {godzina(se['czas'])}"
        cz = [f"teraz: {i['t']}" for i in plan if i["s"] == "in_progress"]
        czeka = [i["t"] for i in plan if i["s"] != "in_progress"]
        if czeka:
            cz.append("dalej: " + "; ".join(czeka))
        for el in se.get("powiazane") or []:
            cz.append("w tle: " + (krotko_o_zadaniu(el["w"]) if el.get("w") is not None
                                   else f"program „{przytnij(krotkie_polecenie(el['p']['cl']), 50)}”"))
        for opis, stan, _pol in se["tlo"]:
            cz.append(f"w tle: „{opis}”" + ("" if stan == "działa" else " (bez informacji o końcu)"))
        otwarte.append(f"• „{tytul}” ({kto}): " + " · ".join(cz))
    if otwarte:
        linie += ["", k("Sesje z otwartą pracą:", "1")] + otwarte

    # 3) zaplanowane
    plan_win = harmonogram_windows(projekt)
    plan_cl = kontekst_sesji(projekt).get("claude_harmonogram") or []
    if not plan_win and not plan_cl:
        linie += ["", k("Zaplanowane: brak.", "1")]
    else:
        linie += ["", k("Zaplanowane:", "1")]
        for nazwa, stan, nast in plan_win:
            st = stan.lower()
            linie.append(f"• „{nazwa}”: " + ("wyłączone" if st == "disabled" else "działa teraz" if st == "running"
                                              else f"następne {kiedy(nast)}" if nast else "bez terminu"))
        linie += ["• " + t for t in plan_cl]

    # 4) przed toba (STAN.md): najpierw decyzje, potem kroki, kazdy punkt skrocony
    data, kroki, czeka = sekcje_stanu(projekt)
    if data is not None and (kroki or czeka):
        dz = f" (STAN.md z {data})" if data else ""
        linie += ["", k("Przed Tobą" + dz + ":", "1")]
        if czeka:
            linie.append("Do decyzji:")
            linie += ["• " + przytnij(t, 140) for t in czeka]
        if kroki:
            linie.append("Następne kroki:")
            linie += ["• " + przytnij(t, 140) for t in kroki]
    linie += ["", dyski(projekt, wczytaj_zadania(projekt))]
    return "\n".join(linie)


# ---------- co jeszcze zostalo (prostym jezykiem) ----------

def zdanie_zadania(w, z_sesja=True):
    """Jedno zdanie o zadaniu w tle (+ z ktorej sesji, gdy wiadomo)."""
    t = _zdanie_zadania(w)
    if z_sesja and w.get("sesja") and t.endswith("."):
        t = f"{t[:-1]} (uruchomione {opis_sesji(w['sesja'])})."
    return t


def _zdanie_zadania(w):
    """Jedno zdanie o zadaniu w tle: co z nim jest i czy cos zostalo."""
    n, st = w.get("nazwa") or w.get("id"), w.get("status")
    zr, razem, jedn = w.get("zrobione"), w.get("razem"), w.get("jednostka") or "szt."
    ile = f"{zr} z {razem} {jedn}" if zr is not None and razem else (f"{zr} {jedn}" if zr is not None else "")
    brak = razem - zr if zr is not None and razem and zr < razem else 0
    if st == "BŁĄD":
        return f"„{n}”: nie udało się odczytać stanu tego zadania."
    if st == "GOTOWE":
        if brak:
            return (f"„{n}”: praca się skończyła, ale brakuje {brak} {jedn} ({ile}). "
                    f"Zobacz błędy w logu albo dograj brakujące ręcznie.")
        t = f"„{n}”: skończone ({ile})." if ile else f"„{n}”: skończone."
        t += " Nic tu już nie zostało."
        if w.get("bledy"):
            t += " W logu są wpisy o błędach z ostatniego uruchomienia, ale wszystkie pliki są na miejscu."
        return t
    if st == "TRWA":
        t = f"„{n}”: trwa" + (f", gotowe {ile}" if ile else "")
        if brak:
            t += f", zostało {brak} {jedn}"
        if w.get("eta"):
            t += f", koniec ok. {godzina(time.time() + w['eta'])}"
        return t + "."
    if st == "ZAWIESZONE?":
        return (f"„{n}”: chyba utknęło: nic się nie zmienia od {czas(w.get('bezczynnosc', 0))}"
                + (f", zostało {brak} {jedn}" if brak else "") + ".")
    if st == "PRZERWANE":
        return f"„{n}”: przerwane: program już nie działa, a brakuje {brak} {jedn} ({ile}). Trzeba uruchomić ponownie."
    return f"„{n}”: program się zakończył" + (f" ({ile})" if ile else "") + "."


_HARMONOGRAM = {"t": 0, "projekt": None, "wynik": []}


def harmonogram_windows(projekt):
    """Zadania Harmonogramu Windows, ktore uruchamiaja cos z folderu projektu (pamiec podreczna 10 min)."""
    if os.name != "nt":
        return []
    if _HARMONOGRAM["projekt"] == str(projekt) and time.time() - _HARMONOGRAM["t"] < 600:
        return _HARMONOGRAM["wynik"]
    ps = ("$p = $env:POSTEP_P; Get-ScheduledTask | Where-Object { ($_.Actions | ForEach-Object "
          "{ \"$($_.Execute) $($_.Arguments) $($_.WorkingDirectory)\" }) -like \"*$p*\" } | ForEach-Object "
          "{ $i = $_ | Get-ScheduledTaskInfo; $n = ''; if ($i.NextRunTime) { $n = $i.NextRunTime.ToString('yyyy-MM-dd HH:mm') }; "
          "'{0}|{1}|{2}' -f $_.TaskName, $_.State, $n }")
    wynik = []
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps], capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=30, creationflags=BEZ_OKNA,
                           env=dict(os.environ, POSTEP_P=str(projekt)))
        for l in r.stdout.splitlines():
            cz = l.strip().split("|")
            if len(cz) == 3:
                wynik.append(tuple(cz))
    except (OSError, subprocess.SubprocessError):
        pass
    _HARMONOGRAM.update(t=time.time(), projekt=str(projekt), wynik=wynik)
    return wynik


def kiedy(tekst):
    """'2026-11-20 20:00' -> 'dziś o 20:00' / 'jutro o 03:00' / '25.11 o 08:00'."""
    try:
        t = time.strptime(tekst, "%Y-%m-%d %H:%M")
    except ValueError:
        return tekst
    dzis = time.localtime()
    roznica = (time.mktime(t[:3] + (12, 0, 0, 0, 0, -1)) - time.mktime(dzis[:3] + (12, 0, 0, 0, 0, -1))) / 86400
    dzien = {0: "dziś", 1: "jutro"}.get(round(roznica), time.strftime("%d.%m", t))
    return f"{dzien} o {time.strftime('%H:%M', t)}"


def sekcje_stanu(projekt):
    """Z STAN.md: punkty z 'Następny krok' i 'Czeka na ciebie', bez polecen i znacznikow Markdown."""
    p = plik_stanu(projekt)
    if p is None:
        return None, [], []
    tekst = p.read_text(encoding="utf-8", errors="replace")
    data = (re.search(r"(?m)^ostatnia_praca:\s*(\S+)", tekst) or [None, ""])[1]

    def sekcja(naglowek):
        m = re.search(rf"(?ms)^##\s*{naglowek}[^\n]*\n(.*?)(?=^##\s|\Z)", tekst)
        punkty = []
        for l in (m.group(1).splitlines() if m else []):
            m2 = re.match(r"\s*(?:[-*]|\d+[.)])\s+(.*)", l)
            if not m2:
                continue
            t = m2.group(1)

            def kod(x):  # polecenie (ze spacja) znika, sciezka -> ostatni czlon w cudzyslowie
                s = x.group(1)
                if re.search(r"\s", s):
                    return ""
                if re.search(r"[\\/]", s):
                    return "„" + [c for c in re.split(r"[\\/]", s) if c][-1] + "”"
                return s
            t = re.sub(r"`([^`]*)`", kod, t)
            t = re.sub(r":\s*\(", " (", t)
            t = re.sub(r"\*\*|__", "", t)
            t = re.sub(r"\(\s*[,;:]?\s*\)", "", t)
            t = re.sub(r"\s+([,.;:)])", r"\1", re.sub(r"\s{2,}", " ", t)).strip(" :")
            if t and t.lower() not in ("nic", "brak", "nic."):
                punkty.append(t)
        return punkty

    return data, sekcja(r"Następny krok"), sekcja(r"Czeka na (?:ciebie|Ciebie)")


def kontekst_sesji(projekt):
    return wczytaj_json(katalog_postepu(projekt) / "kontekst.json", {})


def linie_sesji(s, szer):
    teraz = time.time()
    tytul = s["tytul"] or f"sesja {str(s['id'] or '')[:8]}"
    otwarte = [i for i in s["plan"] if i["s"] != "completed"]
    w_toku = [i["t"] for i in otwarte if i["s"] == "in_progress"]
    czeka = [i["t"] for i in otwarte if i["s"] != "in_progress"]
    kiedy_t = "ta sesja" if s.get("ta") else f"ostatnio {godzina(s['czas'])}, {czas(teraz - s['czas'])} temu"
    powiazane = s.get("powiazane") or []
    if not otwarte and not s["tlo"] and not powiazane:
        return zawin(f"„{tytul}” ({s['rodzaj']}, {kiedy_t}): plan skończony, nic tej sesji nie pracuje w tle.",
                     szer)
    linie = zawin(f"„{tytul}” ({s['rodzaj']}, {kiedy_t}):", szer)
    wc = "      "
    for el in powiazane:  # praca w tle uruchomiona z tej sesji (log/blokada/skrypt wymienione w jej poleceniach)
        if el.get("w") is not None:
            t = krotko_o_zadaniu(el["w"])
        else:
            p = el["p"]
            od = f" od {godzina(p['start'])}" if p.get("start") else ""
            t = f"program „{przytnij(krotkie_polecenie(p['cl']), 60)}” działa{od} (bez licznika postępu)."
        linie += zawin(f"w tle: {t}", szer, wc, wc + "  ")
    for t in w_toku:
        linie += zawin(f"teraz: {t}", szer, wc, wc + "  ")
    if czeka:
        linie += zawin("zostało: " + "; ".join(czeka), szer, wc, wc + "  ")
    for opis, stan, _pol in s["tlo"]:
        dop = "działa" if stan == "działa" else "bez informacji o końcu"
        linie += zawin(f"w tle: „{opis}” ({dop})", szer, wc, wc + "  ")
    return linie


def co_zostalo(projekt, obs, wyniki, szer):
    """Sekcja na koniec odczytu: zdania o tym, co jeszcze jest do zrobienia teraz, w planie i w projekcie."""
    linie = [k("CO JESZCZE ZOSTAŁO DO ZROBIENIA", "1"), ""]
    ks = kontekst_sesji(projekt)

    # 1) teraz w tle: zadania zapisane i wykryte + programy z folderu projektu
    linie.append(k("Teraz w tle", "1"))
    glowne, zakonczone = podzial(wyniki)
    pracuje = [w for w in glowne if w.get("status") in ("TRWA", "ZAWIESZONE?")]
    reszta = [w for w in glowne if w not in pracuje]  # np. blad odczytu
    # zakonczone pokazuje lista na gorze; tu tylko te, po ktorych zostala praca (przerwane, braki)
    do_dokonczenia = [w for w in zakonczone if w["status"] == "PRZERWANE" or (
        w["status"] == "GOTOWE" and w.get("razem") and w.get("zrobione") is not None and w["zrobione"] < w["razem"])]
    if not pracuje and not obs.programy:
        linie.append("  Nic nie pracuje.")
    elif not pracuje:
        linie.append("  Żadne zadanie z licznikiem nie pracuje.")
    if pracuje:
        linie.append(f"  Pracuje {len(pracuje)} {odmiana(len(pracuje), 'zadanie', 'zadania', 'zadań')}:")
        for w in pracuje:
            linie += zawin(zdanie_zadania(w), szer)
    for w in reszta:
        linie += zawin(zdanie_zadania(w), szer)
    if do_dokonczenia:
        linie.append("  Do dokończenia (zakończone w ostatnich 2 h):")
        for w in do_dokonczenia:
            linie += zawin(zdanie_zadania(w), szer)
    if obs.programy:
        linie.append("  Działają też programy uruchomione z tego folderu (bez licznika postępu):")
        for p in obs.programy:
            od = f" od {godzina(p['start'])}" if p.get("start") else ""
            ses = f", uruchomiony {opis_sesji(p['sesja'])}" if p.get("sesja") else ""
            linie += zawin(f"„{przytnij(krotkie_polecenie(p['cl']), 70)}”{od} (PID {p['pid']}{ses}).", szer)
    if not obs.procesy_ok:
        linie.append(k("  ! Nie udało się odczytać listy procesów: stan programów niepewny.", "33"))
    linie.append("")

    # 2) sesje Claude i Codex w tym projekcie (z transkrypcji)
    linie.append(k("Sesje Claude i Codex w tym projekcie", "1"))
    if not obs.sesje:
        linie.append("  Żadna sesja nie ma teraz otwartej pracy ani pracy w tle.")
    for s in obs.sesje:
        linie += linie_sesji(s, szer)
    if obs.sesje_pominiete:
        n = obs.sesje_pominiete
        linie += zawin(f"(pominięte: {n} {odmiana(n, 'sesja', 'sesje', 'sesji')} z ostatnich 6 h, "
                       f"{odmiana(n, 'zakończona', 'zakończone', 'zakończonych')} ponad 2 h temu, bez pracy w tle)",
                       szer, "  ")
    linie.append("")

    # 3) zaplanowane na pozniej: Harmonogram Windows + zadania Claude (liste Claude zapisuje w kontekst.json)
    plan_win = harmonogram_windows(projekt)
    plan_cl = ks.get("claude_harmonogram")
    linie.append(k("Zaplanowane na później (uruchomią się same)", "1"))
    if not plan_win and not plan_cl:
        linie.append("  Nic nie jest zaplanowane." if plan_cl is not None
                     else "  W Harmonogramie Windows nic nie ma dla tego folderu.")
    for nazwa, stan, nast in plan_win:
        if stan.lower() == "disabled":
            t = f"„{nazwa}” (Windows): wyłączone, samo się nie uruchomi."
        elif stan.lower() == "running":
            t = f"„{nazwa}” (Windows): działa właśnie teraz."
        elif nast:
            t = f"„{nazwa}” (Windows): następne uruchomienie {kiedy(nast)}."
        else:
            t = f"„{nazwa}” (Windows): nie ma zaplanowanego kolejnego uruchomienia."
        linie += zawin(t, szer)
    for t in plan_cl or []:
        linie += zawin(t, szer)
    if plan_cl is None:
        linie += zawin("Zadania Claude z harmonogramu pokazuje odczyt /progress uruchomiony w Claude.", szer, "  ")
    elif ks.get("zapisano"):
        linie += zawin(f"(zadania Claude wg zapisu z {ks['zapisano']})", szer, "  ")
    linie.append("")

    # 4) caly projekt: z STAN.md
    data, kroki, czeka = sekcje_stanu(projekt)
    linie.append(k("W całym projekcie" + (f" (wg STAN.md z {data})" if data else ""), "1"))
    if data is None:
        linie.append("  Ten folder nie ma STAN.md, więc nie wiem, co jest zaplanowane w projekcie.")
    else:
        if kroki:
            linie.append("  Następne kroki:")
            for t in kroki:
                linie += zawin(t, szer)
        else:
            linie.append("  W STAN.md nie ma zapisanych następnych kroków.")
        linie.append("  Czeka na Twoją decyzję:" if czeka else "  Nic nie czeka na Twoją decyzję.")
        for t in czeka:
            linie += zawin(t, szer)
    return linie + [""]


def powiadom(tytul, tekst):
    sys.stdout.write("\a")
    sys.stdout.flush()
    wspolny = os.path.expanduser("~/.claude/hooks/powiadom.py")  # Windows + telefon (ntfy), wspólne z hookami
    if os.path.exists(wspolny):
        try:
            subprocess.Popen([sys.executable, "-I", wspolny, "--wyslij", tytul, tekst], creationflags=BEZ_OKNA,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return
        except OSError:
            pass
    if os.name != "nt":
        return
    ps = ("Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; "
          "$n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; "
          "$n.Visible = $true; $n.ShowBalloonTip(10000, $env:POSTEP_T, $env:POSTEP_X, 'Info'); "
          "Start-Sleep -Seconds 12; $n.Dispose()")
    try:
        subprocess.Popen(["powershell", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps],
                         env=dict(os.environ, POSTEP_T=tytul, POSTEP_X=tekst), creationflags=BEZ_OKNA,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        pass


def opis_zmiany(w):
    zr, razem = w.get("zrobione"), w.get("razem")
    ile = f" ({zr} z {razem})" if zr is not None and razem else (f" ({zr})" if zr is not None else "")
    return {"GOTOWE": f"Gotowe{ile}.", "PRZERWANE": f"Proces się zakończył przed końcem{ile}.",
            "ZAKONCZONE": f"Proces się zakończył{ile}.",
            "ZAWIESZONE?": f"Brak postępu od {czas(w.get('bezczynnosc', 0))}{ile}."}.get(w["status"], w["status"])


# ---------- komendy ----------

def kom_live(a, projekt):
    obs = Obserwator(projekt)
    poprzednie = {}
    pierwsza = True
    try:
        while True:
            wyniki = obs.runda()
            tekst = ekran(projekt, obs, wyniki, ODSWIEZANIE)
            if KOLOR:
                sys.stdout.write("\x1b[H\x1b[2J\x1b[3J")
            else:
                sys.stdout.write("\n" + "─" * 40 + "\n")
            print(tekst, flush=True)
            for w in wyniki:
                przed = poprzednie.get(w["id"])
                if przed and przed != w["status"] and w["status"] in KONCOWE + ("ZAWIESZONE?",) and not pierwsza:
                    powiadom(f"Postęp: {w['nazwa']}", opis_zmiany(w))
                poprzednie[w["id"]] = w["status"]
            pierwsza = False
            aktywne = [w for w in wyniki if w["status"] not in KONCOWE]
            if wyniki and not aktywne and not obs.programy:
                print(k("\nWszystkie zadania zakończone. Obserwator się wyłączył.", "1"))
                return 0
            time.sleep(ODSWIEZANIE)
    except KeyboardInterrupt:
        print("\nZatrzymano obserwatora (zadania w tle działają dalej).")
        return 0


def kom_odczyt(a, projekt):
    obs = Obserwator(projekt)
    wyniki = obs.runda()
    print(ekran_krotki(projekt, obs, wyniki) if a.krotko else ekran(projekt, obs, wyniki))
    return 0


def kom_dodaj(a, projekt):
    p = katalog_postepu(projekt) / "zadania.json"
    dane = wczytaj_json(p, {"zadania": []})
    zadania = dane.setdefault("zadania", [])
    z = next((x for x in zadania if x.get("id") == a.id), None)
    nowe = z is None
    if nowe:
        z = {"id": a.id, "dodano": time.strftime("%Y-%m-%d %H:%M")}
        zadania.append(z)
    for pole in POLA_DODAJ:
        v = getattr(a, pole)
        if v is not None:
            z[pole] = None if v == "" else v
    z = {kl: v for kl, v in z.items() if v is not None}
    zadania[[x.get("id") for x in zadania].index(a.id)] = z
    for kl in ("regex_postep", "regex_zrobione", "regex_razem", "regex_bledow", "regex_konca", "regex_startu"):
        if z.get(kl):
            try:
                re.compile(z[kl])
            except re.error as e:
                print(f"BŁĄD: {kl} nie jest poprawnym wyrażeniem regularnym: {e}")
                return 1
    if not any(z.get(kl) for kl in ("folder", "log", "plik_postepu", "pid", "lock", "proces")):
        print("BŁĄD: podaj co najmniej jedną miarę: --folder, --log, --plik-postepu, --pid, --lock albo --proces.")
        return 1
    for kl in ("folder", "log", "plik_postepu", "lock"):
        if z.get(kl) and not sciezka(projekt, z[kl]).exists():
            print(f"uwaga: {kl} jeszcze nie istnieje: {sciezka(projekt, z[kl])}")
    zapisz_json(p, dane)
    stan_p = katalog_postepu(projekt) / "stan.json"
    stan = wczytaj_json(stan_p, {})
    stan.pop(a.id, None)
    zapisz_json(stan_p, stan)
    print(f"{'Dodano' if nowe else 'Zaktualizowano'} zadanie '{a.id}' w {p}")
    return 0


def kom_usun(a, projekt):
    p = katalog_postepu(projekt) / "zadania.json"
    dane = wczytaj_json(p, {"zadania": []})
    przed = len(dane.get("zadania", []))
    if a.zakonczone:
        koncowe = {w["id"] for w in Obserwator(projekt).runda() if w["status"] in KONCOWE}
        dane["zadania"] = [z for z in dane.get("zadania", []) if z.get("id") not in koncowe]
    elif a.id:
        dane["zadania"] = [z for z in dane.get("zadania", []) if z.get("id") != a.id]
    else:
        print("Podaj --id ID albo --zakonczone.")
        return 1
    zapisz_json(p, dane)
    print(f"Usunięte zadania: {przed - len(dane['zadania'])}, pozostałe: {len(dane['zadania'])}.")
    return 0


def kom_kontekst(a, projekt):
    """Claude zapisuje zadania Claude z harmonogramu (--claude). --zostalo/--pusto: zgodnosc wstecz, nieuzywane
    (plan kazdej sesji skrypt czyta sam z transkrypcji)."""
    p = katalog_postepu(projekt) / "kontekst.json"
    dane = wczytaj_json(p, {})
    dane.pop("sesja", None)
    if a.claude is not None or a.bez_claude:
        dane["claude_harmonogram"] = [] if a.bez_claude else a.claude
    dane["zapisano"] = time.strftime("%d.%m %H:%M")
    zapisz_json(p, dane)
    print(f"Zapisano kontekst: {len(dane.get('claude_harmonogram') or [])} zadań Claude ({p}).")
    return 0


def plik_stanu(kat):
    """A2: plik stanu projektu - najpierw docs/STAN.md (obecny wzor), potem STAN.md; brak: None."""
    for rel in ("docs/STAN.md", "STAN.md"):
        if (Path(kat) / rel).is_file():
            return Path(kat) / rel
    return None


def znajdz_projekt(start):
    """Najblizszy folder w gore od `start` z _robocze/postep/zadania.json albo docs/STAN.md / STAN.md; gdy brak: `start`."""
    p = Path(start).resolve()
    for kat in (p, *p.parents):
        if (katalog_postepu(kat) / "zadania.json").is_file() or plik_stanu(kat):
            return kat
    return p


def kom_tokeny(a, projekt):
    """B9: tokeny z zapisow sesji Claude na tym komputerze (~/.claude/projects): ta sesja, dzis, 7 i 30 dni.
    Kazda odpowiedz modelu raz (po message.id, ostatni zapis wygrywa - zapisy powtarzaja rekordy).
    Wynik JSON: okres -> {modele: {model: [odczyt, zapis, wejscie, wyjscie]}, sesje, tury}. Ceny liczy pasek (tabela CENY)."""
    teraz = time.time()
    lt = time.localtime(teraz)
    polnoc = time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday, 0, 0, 0, 0, 0, -1))
    progi = {"dzis": polnoc, "d7": teraz - 7 * 86400, "d30": teraz - 30 * 86400}
    sesja_id = a.id or os.environ.get("CLAUDE_CODE_SESSION_ID") or ""
    baza = Path.home() / ".claude" / "projects"
    okresy = {k: {"modele": {}, "sesje": set(), "tury": 0} for k in ("sesja", "dzis", "d7", "d30")}
    # sesje glowne i ich subagenci (osobne pliki <sesja>/subagents/*.jsonl, liczeni do sesji-rodzica)
    pliki = [(f, f.stem) for f in baza.glob("*/*.jsonl")] + \
            [(f, f.parent.parent.name) for f in baza.glob("*/*/subagents/*.jsonl")]
    for f, sesja in pliki:
        try:
            if f.stat().st_mtime < progi["d30"]:
                continue
            sciezka = str(f.resolve())
            if os.name == "nt" and len(sciezka) >= 250:
                sciezka = "\\\\?\\" + sciezka
            ta = sesja == sesja_id
            odp = {}  # message.id -> (czas, model, usage)
            tury = []
            with open(sciezka, encoding="utf-8", errors="replace") as fh:
                for linia in fh:
                    if '"assistant"' not in linia and '"user"' not in linia:
                        continue
                    try:
                        d = json.loads(linia)
                    except ValueError:
                        continue
                    if not isinstance(d, dict):
                        continue
                    t = iso_na_epoch(d.get("timestamp"))
                    if t is None or t < progi["d30"]:
                        continue
                    m = d.get("message") or {}
                    if d.get("type") == "assistant" and m.get("id") and m.get("usage"):
                        odp[m["id"]] = (t, str(m.get("model") or ""), m["usage"])
                    elif d.get("type") == "user" and not d.get("isMeta") and not d.get("isSidechain")                             and isinstance(m.get("content"), str):
                        tury.append(t)
        except OSError:
            continue
        for t, model, u in odp.values():
            if model.startswith("<"):  # <synthetic> - bez tokenow
                continue
            w = [u.get("cache_read_input_tokens") or 0, u.get("cache_creation_input_tokens") or 0,
                 u.get("input_tokens") or 0, u.get("output_tokens") or 0]
            for k, o in okresy.items():
                if (k == "sesja" and ta) or (k != "sesja" and t >= progi[k]):
                    s = o["modele"].setdefault(model, [0, 0, 0, 0])
                    for i in range(4):
                        s[i] += w[i]
                    o["sesje"].add(sesja)
        for k, o in okresy.items():
            o["tury"] += sum(1 for t in tury if (k == "sesja" and ta) or (k != "sesja" and t >= progi[k]))
    for o in okresy.values():
        o["sesje"] = len(o["sesje"])
    print(json.dumps(okresy, ensure_ascii=False))
    return 0


def main():
    ap = argparse.ArgumentParser(description="Postęp zadań w tle: odczyt (/progress) i live (/progress-live).")
    ap.add_argument("komenda", nargs="?", default="odczyt", choices=["odczyt", "live", "dodaj", "usun", "kontekst", "tokeny"])
    ap.add_argument("--projekt")
    ap.add_argument("--id")
    ap.add_argument("--zakonczone", action="store_true")
    ap.add_argument("--krotko", action="store_true", help="odczyt: zwięzła wersja (panel postępu)")
    ap.add_argument("--zostalo", action="append", help=argparse.SUPPRESS)
    ap.add_argument("--pusto", action="store_true", help=argparse.SUPPRESS)
    ap.add_argument("--claude", action="append", help="kontekst: zadanie Claude z harmonogramu, zdaniem")
    ap.add_argument("--bez-claude", dest="bez_claude", action="store_true", help="kontekst: brak zadań Claude")
    for pole in POLA_DODAJ:
        typ = int if pole in ("razem", "pid") else (float if pole == "zawieszenie_min" else str)
        ap.add_argument("--" + pole.replace("_", "-"), dest=pole, type=typ)
    a = ap.parse_args()
    if a.projekt:
        projekt = Path(a.projekt).resolve()
    elif a.komenda in ("dodaj", "usun", "kontekst"):
        projekt = Path.cwd().resolve()
    else:
        projekt = znajdz_projekt(os.getcwd())
    if a.komenda == "dodaj" and not a.id:
        ap.error("dodaj wymaga --id")
    return {"odczyt": kom_odczyt, "live": kom_live, "dodaj": kom_dodaj, "usun": kom_usun,
            "kontekst": kom_kontekst, "tokeny": kom_tokeny}[a.komenda](a, projekt)


if __name__ == "__main__":
    sys.exit(main())
