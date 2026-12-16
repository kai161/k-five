#!/bin/sh
set -eu
cd "$(dirname "$0")"
export DATABASE_URL="${DATABASE_URL:-postgres:///k_five_local?host=/tmp}"
export LOCAL_DEMO=1
mkdir -p .local
go build -o .local/k-five .
exec .local/k-five
