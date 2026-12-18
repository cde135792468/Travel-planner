#!/usr/bin/env bash
# Encrypt a synthetic/local dump. No network or upload.
set -euo pipefail
umask 077
[[ $# == 3 ]] || { echo 'Usage: encrypt.sh INPUT OUTPUT AGE_RECIPIENT' >&2; exit 2; }
input=$1
output=$2
recipient=$3
[[ -f "$input" && ! -e "$output" && ! -L "$output" && "$recipient" == age1* ]] || exit 2
tmp=$(mktemp -- "${output}.tmp.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
age -r "$recipient" -o "$tmp" "$input"
[[ -s "$tmp" ]]
ln -- "$tmp" "$output"
echo 'Encrypted backup created'
