#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/postgresql@17/bin:/usr/local/bin:$PATH"
url='http://127.0.0.1:8787/'
# Always use the local acceptance database, even if a shell profile exports a different DSN.
export DATABASE_URL='postgres:///k_five_local?host=/tmp'
unset WX_APP_ID WX_APP_SECRET
ready() {
  curl --noproxy '*' -fsS --max-time 1 "${url}mini/controller.js" 2>/dev/null | cmp -s - mini/controller.js
}
show_tree() {
  echo "愿有一树已就绪  $url"
  if [ "${K_FIVE_NO_OPEN:-}" != 1 ]; then /usr/bin/open "$url"; fi
}
if ! psql -X -w -d "$DATABASE_URL" -Atqc 'select 1' >/dev/null; then
  echo '请检查本机 PostgreSQL 和 k_five_local 数据库是否可用。'
  exit 1
fi
if ready; then
  show_tree
  exit 0
fi
if /usr/sbin/lsof -nP -iTCP:8787 -sTCP:LISTEN >/dev/null; then
  echo '8787 端口已有其他服务或旧版本在运行，未停止该进程。'
  exit 1
fi
echo '正在启动本地验收版…'
./run.sh &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM HUP
for ((i=0;i<150;i++)); do
  if ! kill -0 "$pid" 2>/dev/null; then wait "$pid"; exit 1; fi
  if ready; then
    show_tree
    echo '验收期间请保留此窗口。按 Control+C 停止本次启动的服务。'
    wait "$pid"
    exit 0
  fi
  sleep 0.2
done
echo '启动超时，请查看上方提示。'
exit 1
