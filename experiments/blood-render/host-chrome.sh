#!/usr/bin/env bash
args=()
for arg in "$@"; do
    case "$arg" in
        --font-render-hinting=none|--disable-lcd-text) ;;
        *) args+=("$arg") ;;
    esac
done
exec "$REAL_CHROME" "${args[@]}"
