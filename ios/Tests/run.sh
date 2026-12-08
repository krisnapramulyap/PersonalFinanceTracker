#!/bin/bash
# Tes lapisan API (Models + APIClient) di macOS terhadap server tiruan.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
mkfifo "$tmp/port"
node mock.mjs > "$tmp/port" &
mock=$!
trap 'kill $mock; rm -rf "$tmp"' EXIT
read -r port < "$tmp/port"
xcrun swiftc -o "$tmp/test" ../SmartFinanceTracker/Models.swift ../SmartFinanceTracker/APIClient.swift main.swift
"$tmp/test" "http://127.0.0.1:$port"
