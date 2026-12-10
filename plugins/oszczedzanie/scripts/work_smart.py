"""Hook UserPromptSubmit dla /work-smart: bez modelu, dopisuje jedną linię tylko przy sygnale.

1. Sygnał L/XL z treści polecenia (słowa, liczby z jednostkami, ścieżki: folder = liczba plików,
   plik = szacunek słów) -> "Sygnał L/XL: <powód> -> /work-smart".
2. Licznik kontekstu z transcript_path (ostatnie message.usage) -> podpowiedź na próg, potem krótkie
   przypomnienie w każdej turze, aż powstanie docs/przekaz.md albo padnie /end (0.2.2).
Każdy błąd = brak wyjścia. Stan: tylko id sesji i próg (bez treści poleceń).
Test: python -I work_smart.py --test "<polecenie>" [ścieżka_transkrypcji]
"""
import json
import os
import re
import sys
import time
from pathlib import Path

PROGI_KONTEKSTU = [200_000, 300_000, 400_000, 600_000, 800_000]  # 0.2.1: samodzielny /end od 200 tys. (użytkownik 10.12)
STAN = Path.home() / ".claude" / "hooks" / "work_smart_stan.json"  # stan poza katalogiem pluginu
STAN.parent.mkdir(parents=True, exist_ok=True)
LIMIT_PLIKOW = 2000
LIMIT_CZASU = 0.8  # s na przeglądanie folderów
TEKSTOWE = {".md", ".txt", ".srt", ".vtt", ".json", ".jsonl", ".csv", ".html", ".htm", ".py", ".js", ".ts",
            ".xml", ".yaml", ".yml", ".log", ".tex", ".rst"}
BAJTY_NA_SLOWO = {"tekst": 6.5, ".pdf": 30, ".docx": 15, ".pptx": 40}

JEDNOSTKI = r"(plik\w*|kurs\w*|lekcj\w*|wideo|film\w*|nagra\w*|dokument\w*|transkrypcj\w*|folder\w*|modu\w*|rozdzia\w*|stron\w*|notat\w*|odcink\w*|maili|e-maili|wiadomo\w*)"
SLOWA_MOCNE = [
    (r"\bsubagent\w*", "subagent"),
    (r"\bclaude\s+-p\b", "claude -p"),
    (r"\bw\s+tle\b", "praca w tle"),
    (r"\bparti[aęi]\b", "partia"),
    (r"\bprzetw[oó]rz\w*", "przetwarzanie"),
    (r"\btranskrypcj\w*", "transkrypcje"),
]
RE_WSZYSTKIE = re.compile(r"\b(wszystk\w*|każd\w*|cał\w*)\s+(\w+\s+){0,2}" + JEDNOSTKI, re.I)
RE_LICZBA = re.compile(r"\b(\d{1,6})\s+(\w+\s+)?" + JEDNOSTKI, re.I)
RE_SCIEZKA = re.compile(r'"([A-Za-z]:[\\/][^"\n]+)"|`([A-Za-z]:[\\/][^`\n]+)`|([A-Za-z]:[\\/][^\s"\'`<>|*?,;)]*)')


def przegladaj(folder, t0):
    pliki = slowa = 0
    stos = [folder]
    while stos:
        if time.time() - t0 > LIMIT_CZASU or pliki >= LIMIT_PLIKOW:
            return pliki, slowa, True
        try:
            with os.scandir(stos.pop()) as it:
                for e in it:
                    if e.is_dir(follow_symlinks=False):
                        if not e.name.startswith((".", "__")) and e.name not in ("node_modules",):
                            stos.append(e.path)
                    elif e.is_file(follow_symlinks=False):
                        pliki += 1
                        slowa += slowa_pliku(e.name, e.stat().st_size)
        except OSError:
            pass
    return pliki, slowa, False


def slowa_pliku(nazwa, rozmiar):
    ext = os.path.splitext(nazwa)[1].lower()
    if ext in TEKSTOWE:
        return int(rozmiar / BAJTY_NA_SLOWO["tekst"])
    if ext in BAJTY_NA_SLOWO:
        return int(rozmiar / BAJTY_NA_SLOWO[ext])
    return 0


def sygnal_lxl(prompt):
    powody = []
    for wzor, opis in SLOWA_MOCNE:
        if re.search(wzor, prompt, re.I):
            powody.append(opis)
    m = RE_WSZYSTKIE.search(prompt)
    if m:
        powody.append(f"„{m.group(0).strip()}”")
    for m in RE_LICZBA.finditer(prompt):
        if int(m.group(1)) >= 5:
            powody.append(f"„{m.group(0).strip()}”")
            break
    t0 = time.time()
    widziane = set()
    for m in RE_SCIEZKA.finditer(prompt):
        s = (m.group(1) or m.group(2) or m.group(3) or "").rstrip(".:")
        if not s or s in widziane or len(s) < 4:
            continue
        widziane.add(s)
        p = Path(s)
        try:
            if p.is_dir():
                pliki, slowa, uciete = przegladaj(str(p), t0)
                if pliki >= 10 or slowa >= 10_000:
                    ile = f"≥ {pliki}" if uciete else str(pliki)
                    powody.append(f"folder {p.name or s}: {ile} plików, ~{slowa // 1000} tys. słów")
            elif p.is_file():
                slowa = slowa_pliku(p.name, p.stat().st_size)
                if slowa >= 10_000:
                    powody.append(f"plik {p.name}: ~{slowa // 1000} tys. słów")
        except OSError:
            continue
    return powody


def kontekst(transcript):
    if not transcript or not os.path.isfile(transcript):
        return 0
    with open(transcript, "rb") as f:
        f.seek(0, 2)
        n = f.tell()
        f.seek(max(0, n - 400_000))
        linie = f.read().decode("utf-8", "replace").splitlines()
    for linia in reversed(linie):
        if '"usage"' not in linia:
            continue
        try:
            d = json.loads(linia)
        except ValueError:
            continue
        msg = d.get("message") or {}
        u = msg.get("usage") if isinstance(msg, dict) else None
        if d.get("type") == "assistant" and u and not d.get("isSidechain"):
            return (u.get("input_tokens") or 0) + (u.get("cache_read_input_tokens") or 0) + \
                (u.get("cache_creation_input_tokens") or 0)
    return 0


def podpowiedz_kontekstu(sesja, tokeny, cwd="", prompt=""):
    """0.2.2: przypomina w każdej turze od 200 tys., aż powstanie docs/przekaz.md (/end); kolejny próg wznawia."""
    prog = max([p for p in PROGI_KONTEKSTU if tokeny >= p], default=0)
    if not prog or not sesja:
        return None
    try:
        stan = json.loads(STAN.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        stan = {}
    teraz = time.time()
    stan = {k: v for k, v in stan.items() if teraz - v.get("t", 0) < 7 * 86400}
    s = dict(stan.get(sesja) or {})
    pierwszy = s.get("prog", 0) < prog
    if not pierwszy:
        zapisany = prompt.lstrip().startswith("/end")
        try:
            przekaz = Path(cwd) / "docs" / "przekaz.md"
            zapisany = zapisany or (bool(cwd) and przekaz.is_file() and przekaz.stat().st_mtime >= s.get("t", teraz))
        except OSError:
            pass
        if zapisany and s.get("zapisany", 0) < s["prog"]:
            s["zapisany"] = s["prog"]
    if s.get("zapisany", 0) >= prog:
        wynik = None
    elif pierwszy:
        s.update(prog=prog, t=teraz)
        wynik = (f"Kontekst {tokeny // 1000} tys. tokenów (≥ 200 tys.): przy najbliższym zamkniętym zadaniu lub etapie "
                 f"(nic w połowie) wykonaj na końcu tej tury kroki /end (SKILL.md rdzen:end) i napisz jednym zdaniem, "
                 f"że warto /clear; gdy zadanie trwa - dokończ je najpierw.")
    else:
        wynik = (f"Przypomnienie: kontekst {tokeny // 1000} tys., /end jeszcze nie zrobiony - jeśli ta tura zamyka "
                 f"zadanie lub etap, na jej końcu kroki rdzen:end i „Zapisane, warto /clear”.")
    if s != stan.get(sesja):
        stan[sesja] = s
        tmp = STAN.with_suffix(".tmp")
        tmp.write_bytes(json.dumps(stan).encode("utf-8"))
        os.replace(tmp, STAN)
    return wynik


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "--test":
        dane = {"prompt": sys.argv[2], "transcript_path": sys.argv[3] if len(sys.argv) > 3 else "",
                "session_id": "test"}
    else:
        dane = json.loads(sys.stdin.buffer.read().decode("utf-8", "replace") or "{}")
    prompt = dane.get("prompt") or ""
    linie = []
    if prompt and not prompt.lstrip().startswith(("/work-smart", "/end", "/start", "/clear")):
        powody = sygnal_lxl(prompt)
        if powody:
            linie.append("Sygnał L/XL: " + "; ".join(dict.fromkeys(powody))[:300]
                         + " → jeśli to zadanie L/XL (nie S/M): najpierw /work-smart.")
    try:
        p = podpowiedz_kontekstu(dane.get("session_id"), kontekst(dane.get("transcript_path")),
                                  dane.get("cwd") or "", prompt)
        if p:
            linie.append(p)
    except Exception:
        pass
    if linie:
        out = {"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": "\n".join(linie)}}
        sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
