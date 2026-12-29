#!/bin/sh
set -eu
mkdir work
cd work
tar -xf -
ln -s /opt/node_modules
node_modules/.bin/esbuild web.jsx --bundle --minify --outfile=src/main/resources/static/app.js
mvn -o -B -ntp -Dmaven.repo.local=/opt/repository package
echo '::junit-ok::'
jar tf target/board.jar | grep "^BOOT-INF/lib/.*.jar$"
BOARD_EDITOR_TOKEN=localqa DATABASE_URL=jdbc:h2:mem:browser java -jar target/board.jar &
pid=$!
trap 'kill "$pid" || true' EXIT
curl --fail --silent --retry-all-errors --retry 60 --retry-delay 1 http://127.0.0.1:8080/cards
AWS_EXECUTION_ENV=nodejs24.x node browser.cjs
echo '::browser-ok::'
kill "$pid"
wait "$pid" || true
trap - EXIT
sha256sum target/board.jar
echo '::artifact::'
cat target/board.jar
