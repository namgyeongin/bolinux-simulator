#!/bin/bash
# Cloudflare Pages가 배포할 때 실행한다. 테스트를 통과해야 사이트에 올릴 파일만 dist에 모은다.
set -e
cd "$(dirname "$0")"
node tests/test.mjs
rm -rf dist
mkdir dist
cp -r index.html css js fonts dist
