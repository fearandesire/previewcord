#!/bin/sh
# Chromium with the text settings it otherwise takes from the host switched off.
exec "$REAL_CHROME" --font-render-hinting=none --disable-lcd-text "$@"
