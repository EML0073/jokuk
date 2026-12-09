#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js falta da. Instalatu Node.js LTS eta berriro exekutatu."
  read -r -p "Sakatu Enter irteteko..."
  exit 1
fi
if [ ! -d node_modules ]; then npm install; fi
npx playwright install chromium
xdg-open "$(pwd)/index.html" >/dev/null 2>&1 || true
echo "Web Downloader martxan. Ez itxi terminal hau."
npm start
