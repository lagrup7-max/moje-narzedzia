# moje-narzedzia

Prywatny katalog pluginów Claude Code: jedno źródło prawdy o moich narzędziach. Lista: [KATALOG.md](plugins/rdzen/skills/narzedzia/KATALOG.md) (w Claude: `/narzedzia`). Zasady: [ZASADY.md](ZASADY.md).

## Instalacja na laptopie
```
claude plugin marketplace add <właściciel>/moje-narzedzia
claude plugin install rdzen@moje-narzedzia
claude plugin install oszczedzanie@moje-narzedzia
claude plugin install prompty@moje-narzedzia
claude plugin install powiadomienia@moje-narzedzia
claude plugin install panel-postepu@moje-narzedzia
```
Przed GitHubem (test lokalny): `claude plugin marketplace add D:\Claude\moje-narzedzia`.

## W projekcie (także w chmurze)
W `.claude/settings.json` repo projektu:
```json
{
  "extraKnownMarketplaces": {
    "moje-narzedzia": { "source": { "source": "github", "repo": "<właściciel>/moje-narzedzia" } }
  },
  "enabledPlugins": {
    "rdzen@moje-narzedzia": true,
    "oszczedzanie@moje-narzedzia": true,
    "prompty@moje-narzedzia": true
  }
}
```

## Aktualizacja
Edycja tylko tutaj → zwiększ `version` w `plugin.json` → commit i push → `claude plugin marketplace update moje-narzedzia`.
