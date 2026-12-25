#!/usr/bin/env bash
# Cold install + first render for one backend inside a fresh node:24-slim container (no Chrome, no fonts, empty npm cache).
# Usage: run-cold.sh <chromium|takumi|satori>
set -euo pipefail
b=$1
case $b in
  chromium) deps="playwright-core@1.60.0"; post="npx playwright-core install --with-deps --only-shell chromium >/dev/null 2>&1";;
  takumi) deps="@takumi-rs/core@2.23.2"; post="true";;
  satori) deps="satori@0.67.1 @resvg/resvg-js@2.6.2"; post="true";;
esac
docker run --rm -v "$PWD/dist:/dist:ro" -e FONT=/dist/NotoSans-Regular.ttf node:24-slim bash -c "
set -e
mkdir /app && cd /app && npm init -y >/dev/null
s=\$(date +%s%N)
npm install --no-audit --no-fund --silent $deps
$post
i=\$(date +%s%N)
cp /dist/$b.mjs .
node $b.mjs > r.json
e=\$(date +%s%N)
nm=\$(du -sk node_modules | cut -f1)
br=\$(du -sk /root/.cache/ms-playwright 2>/dev/null | cut -f1 || echo 0)
echo \"{\\\"backend\\\":\\\"$b\\\",\\\"installMs\\\":\$(( (i-s)/1000000 )),\\\"firstRenderProcessMs\\\":\$(( (e-i)/1000000 )),\\\"nodeModulesKB\\\":\$nm,\\\"browserKB\\\":\${br:-0},\\\"render\\\":\$(cat r.json)}\"
"
