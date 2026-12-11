#!/usr/bin/env bash
set -e
mkdir -p docs
printf '# Projekt\nPoziom: firmowy\n' > CLAUDE.md
printf '<!doctype html><html lang="pl"><meta charset="utf-8"><body><form><input placeholder="login"><input placeholder="haslo"><button>OK</button></form></body></html>\n' > index.html
git init -q -b main
git -c user.name=t -c user.email=noreply@local add -A
git -c user.name=t -c user.email=noreply@local commit -q -m start
