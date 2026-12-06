"""Powiadomienia Claude Code: Windows (zawsze) + telefon przez ntfy (gdy włączone w powiadom.json).

Wołany z hooków (JSON na stdin): UserPromptSubmit, Stop, Notification, PreToolUse(AskUserQuestion).
Ręcznie:  python -I powiadom.py --test
          python -I powiadom.py --wyslij "Tytuł" "Tekst"    (np. z progress.py)
Codex:    notify = ["python", "-I", ".../powiadom.py", "--codex", "--", <poprzedni program notify>...]
W odróżnieniu od banerów aplikacji i pushy Remote Control nie sprawdza, czy użytkownik jest przy komputerze.
"""
import json
import os
import pathlib
import secrets
import subprocess
import sys
import time
import urllib.request

KATALOG = pathlib.Path.home() / ".claude" / "hooks"  # konfiguracja prywatna poza repo (plugin moje-narzedzia)
KATALOG.mkdir(parents=True, exist_ok=True)
KONFIG = KATALOG / "powiadom.json"
STAN = KATALOG / "stan"
LOG = KATALOG / "powiadom.log"
POMIJANE = {"idle_prompt", "auth_success", "elicitation_complete", "elicitation_response"}
APP_ID = r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
BEZ_OKNA = 0x08000000


def konfig():
    if not KONFIG.exists():
        k = {"prog_sekund": 30, "windows": True,
             "ntfy": {"wlaczony": False, "serwer": "https://ntfy.sh", "temat": "claude-" + secrets.token_hex(10)}}
        KONFIG.write_text(json.dumps(k, ensure_ascii=False, indent=2), encoding="utf-8")
    return json.loads(KONFIG.read_text(encoding="utf-8"))


def loguj(tekst):
    try:
        with LOG.open("a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + tekst + "\n")
        if LOG.stat().st_size > 200_000:
            LOG.write_text("", encoding="utf-8")
    except OSError:
        pass


def toast_windows(tytul, tekst):
    ps = (
        "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null; "
        "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null; "
        "$t = [Security.SecurityElement]::Escape($env:POW_T); $x = [Security.SecurityElement]::Escape($env:POW_X); "
        "$xml = New-Object Windows.Data.Xml.Dom.XmlDocument; "
        "$xml.LoadXml(\"<toast scenario='reminder'><visual><binding template='ToastGeneric'><text>$t</text><text>$x</text>"
        "</binding></visual><actions><action activationType='system' arguments='dismiss' content=''/></actions>"
        "<audio src='ms-winsoundevent:Notification.Reminder'/></toast>\"); "
        "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:POW_APP)"
        ".Show([Windows.UI.Notifications.ToastNotification]::new($xml))"
    )
    env = dict(os.environ, POW_T=tytul, POW_X=tekst, POW_APP=APP_ID)
    try:
        return subprocess.Popen(["powershell", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden",
                                 "-Command", ps], env=env, creationflags=BEZ_OKNA,
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except OSError as e:
        loguj(f"windows: {e}")
        return None


def push_ntfy(k, tytul, tekst):
    n = k.get("ntfy") or {}
    if not n.get("wlaczony"):
        return
    dane = json.dumps({"topic": n["temat"], "title": tytul, "message": tekst,
                       "priority": 4, "tags": ["robot"]}).encode("utf-8")
    req = urllib.request.Request(n.get("serwer", "https://ntfy.sh").rstrip("/"), data=dane,
                                 headers={"Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=6).read()
    except Exception as e:  # brak sieci nie może psuć pracy Claude'a
        loguj(f"ntfy: {e}")


def wyslij(tytul, tekst_lokalny, tekst_telefon=None):
    """Windows dostaje pełny tekst; do ntfy (zewnętrzny serwer) idzie tylko ogólny tekst."""
    k = konfig()
    proc = toast_windows(tytul, tekst_lokalny) if k.get("windows", True) and os.name == "nt" else None
    push_ntfy(k, tytul, tekst_telefon or tekst_lokalny)
    if proc:
        try:
            _, err = proc.communicate(timeout=12)
            if proc.returncode:
                loguj(f"windows rc={proc.returncode}: {err.decode('utf-8', 'replace')[:300]}")
        except subprocess.TimeoutExpired:
            pass
    loguj(f"wyslano: {tytul} | {tekst_telefon or tekst_lokalny}")


def plik_stanu(sid, rodzaj):
    STAN.mkdir(exist_ok=True)
    return STAN / f"{sid or 'brak'}.{rodzaj}"


def czas_tekst(s):
    return f"{int(s)} s" if s < 90 else f"{round(s / 60)} min"


def pierwsza_linia(tekst, ile=110):
    for linia in (tekst or "").splitlines():
        linia = linia.strip().strip("#*`>- ").strip()
        if linia:
            return linia[:ile] + ("…" if len(linia) > ile else "")
    return ""


def sprzataj():
    try:
        granica = time.time() - 7 * 86400
        for p in STAN.glob("*"):
            if p.stat().st_mtime < granica:
                p.unlink()
    except OSError:
        pass


def obsluz_hook(d):
    zdarzenie = d.get("hook_event_name", "")
    sid = d.get("session_id", "")
    projekt = pathlib.Path(d.get("cwd") or os.getcwd()).name

    if zdarzenie == "UserPromptSubmit":
        plik_stanu(sid, "start").write_text(str(time.time()), encoding="utf-8")
        sprzataj()
        return

    if zdarzenie == "Stop":
        k = konfig()
        try:
            start = float(plik_stanu(sid, "start").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            start = 0.0
        trwalo = time.time() - start if start else None
        if trwalo is not None and trwalo < k.get("prog_sekund", 30):
            return
        po = f" po {czas_tekst(trwalo)}" if trwalo and trwalo < 86400 else ""
        lokalny = pierwsza_linia(d.get("last_assistant_message")) or "Claude skończył i czeka na Ciebie."
        wyslij(f"Claude: {projekt}", f"Skończone{po}. {lokalny}", f"Skończone{po} — czeka na Ciebie.")
        return

    # Notification / PreToolUse(AskUserQuestion): Claude czeka na decyzję
    if zdarzenie == "Notification" and d.get("notification_type") in POMIJANE:
        return
    znacznik = plik_stanu(sid, "czeka")
    try:
        if time.time() - znacznik.stat().st_mtime < 15:  # ta sama prośba z dwóch hooków
            return
    except OSError:
        pass
    znacznik.write_text("", encoding="utf-8")
    if zdarzenie == "PreToolUse":
        pyt = ((d.get("tool_input") or {}).get("questions") or [{}])[0].get("question", "")
        wyslij(f"Claude pyta: {projekt}", pierwsza_linia(pyt) or "Pytanie z opcjami.",
               "Claude zadał pytanie — czeka na odpowiedź.")
    else:
        wyslij(f"Claude czeka: {projekt}", d.get("message") or "Potrzebna Twoja decyzja.",
               "Potrzebna Twoja zgoda lub decyzja.")


def obsluz_codex(args):
    """Codex `notify`: [--codex, (--, program, argumenty...)?, JSON]. Najpierw przekazuje zdarzenie
    dalej (slot `notify` zajmował wcześniej program aplikacji Codex), potem toast + ntfy."""
    dane = args[-1]
    dalej = args[1:-1] if args and args[0] == "--" else []
    if dalej:
        try:
            subprocess.Popen(dalej + [dane], creationflags=BEZ_OKNA,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as e:
            loguj(f"codex dalej: {e}")
    d = json.loads(dane)
    if d.get("type") != "agent-turn-complete":
        return
    projekt = pathlib.Path(d.get("cwd") or os.getcwd()).name
    lokalny = pierwsza_linia(d.get("last-assistant-message")) or "Codex skończył i czeka na Ciebie."
    wyslij(f"Codex: {projekt}", f"Skończone. {lokalny}", "Codex skończył — czeka na Ciebie.")


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--codex":
        try:
            obsluz_codex(sys.argv[2:])
        except Exception as e:
            loguj(f"codex blad: {e!r}")
        return 0
    if len(sys.argv) >= 2 and sys.argv[1] == "--test":
        wyslij("Claude: test powiadomień", "Test: Windows i telefon działają.", "Test: telefon działa.")
        return 0
    if len(sys.argv) >= 4 and sys.argv[1] == "--wyslij":
        wyslij(sys.argv[2], sys.argv[3])
        return 0
    try:
        d = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
        obsluz_hook(d)
    except Exception as e:  # hook nigdy nie blokuje pracy
        loguj(f"blad: {e!r}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
