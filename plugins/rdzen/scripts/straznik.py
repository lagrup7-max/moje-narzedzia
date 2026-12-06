"""Hook PostToolUse (Write/Edit): pilnuje jednego źródła narzędzi.

Gdy zapis trafia do skilli, hooków, agentów, komend lub stylów poza repo moje-narzedzia,
dopisuje do kontekstu przypomnienie: zapytaj użytkownika, czy przenieść zmianę do moje-narzedzia.
Nie blokuje zapisu. Każdy błąd = brak wyjścia.
Test: python straznik.py --test "<ścieżka>"
"""
import json
import sys

OBSZARY = ("/.claude/skills/", "/.claude/hooks/", "/.claude/agents/", "/.claude/commands/",
           "/.claude/output-styles/", "/.claude/workflows/", "/.agents/skills/")
WYJATKI = ("moje-narzedzia", "/.claude/plugins/", "/skills/synced/", "/memory/")


def ocen(sciezka):
    p = "/" + sciezka.replace("\\", "/").lower().lstrip("/")
    if any(w in p for w in WYJATKI):
        return ""
    if any(o in p for o in OBSZARY):
        return ("Strażnik narzędzi: zmieniono narzędzie poza jednym źródłem prawdy "
                f"({sciezka}). Na koniec tej zmiany zapytaj użytkownika jednym pytaniem: "
                "dopisać je do repo moje-narzedzia (D:\\Claude\\moje-narzedzia + wiersz w KATALOG.md, "
                "potem commit i push), czy zostawić tylko w tym projekcie? Nie pytaj ponownie o ten sam plik.")
    return ""


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    if len(sys.argv) >= 3 and sys.argv[1] == "--test":
        print(ocen(sys.argv[2]) or "(bez uwag)")
        return
    try:
        dane = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
        sciezka = (dane.get("tool_input") or {}).get("file_path") or ""
        tekst = ocen(sciezka) if sciezka else ""
    except Exception:
        return
    if tekst:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse",
                                                 "additionalContext": tekst}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
