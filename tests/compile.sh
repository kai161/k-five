#!/bin/sh
set -eu
cd "$(dirname "$0")/../mini"
BIN=/Applications/wechatwebdevtools.app/Contents/Resources/app.asar.unpacked/node_modules/wcc-exec
"$BIN/wcc" -d ./pages/tree/index.wxml >/dev/null
"$BIN/wcsc" ./pages/tree/index.wxss >/dev/null
for f in *.js pages/tree/*.js; do node --check "$f"; done
