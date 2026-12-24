#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 1
export SITE_HOST=localhost MAIL_FROM=server@example.invalid ADMIN_EMAILS=operator@example.invalid
export SMTP_URL=smtps://smtp:2465
POSTGRES_PASSWORD=$(openssl rand -hex 32)
APP_DB_PASSWORD=$(openssl rand -hex 32)
BETTER_AUTH_SECRET=$(openssl rand -hex 36)
export POSTGRES_PASSWORD APP_DB_PASSWORD BETTER_AUTH_SECRET
mkdir deploy/test-certs
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=smtp' \
  -addext 'subjectAltName=DNS:smtp' -keyout deploy/test-certs/smtp.key -out deploy/test-certs/smtp.crt
stack() { docker compose -p "check-${GITHUB_RUN_ID}" -f compose.yaml -f deploy/test.compose.yaml "$@"; }
stack config -q
stack up -d --wait --wait-timeout 160 --build || { stack logs --tail 30 app proxy; exit 1; }
echo 'Recheck migrations and inspect the runtime image'
stack exec -T app node scripts/migrate.mjs
stack exec -T app node -e "const fs=require('node:fs'); if (['.local','.env.local','docs','.git'].some(p=>fs.existsSync(p)) || fs.readdirSync('scripts').sort().join()!=='migrate.mjs,preflight.mjs') throw Error('Unexpected files in runtime image')"
echo 'Check HTTPS and the home page'
for attempt in {1..20}; do
  if stack exec -T proxy cat /data/caddy/pki/authorities/local/root.crt > "$RUNNER_TEMP/root.crt"; then break; fi
  sleep 1
done
endpoint=$(stack port proxy 443)
[[ "$endpoint" == 127.0.0.1:* ]]
site() { curl --connect-to "localhost:443:$endpoint" --fail --silent --show-error --cacert "$RUNNER_TEMP/root.crt" "$@"; }
site https://localhost/api/health | grep -F '"ok":true'
site https://localhost/ -o "$RUNNER_TEMP/home.html"
grep -q 'Поставить цель' "$RUNNER_TEMP/home.html"
echo 'Register and check TLS mail submission'
site https://localhost/api/auth/sign-up/email -X POST -H 'Origin: https://localhost' \
  -H 'Content-Type: application/json' --data "{\"name\":\"Smoke\",\"email\":\"smoke@example.invalid\",\"password\":\"$(openssl rand -hex 18)\"}" -o /dev/null
stack logs smtp | grep -q 'Message accepted'
echo 'Restore a backup to a separate database'
stack exec -T db pg_dump -U ladder -Fc ladder > "$RUNNER_TEMP/ladder.dump"
stack exec -T db createdb -U postgres -O ladder restore_check
stack exec -T db pg_restore -U ladder -d restore_check --exit-on-error --no-owner --no-acl < "$RUNNER_TEMP/ladder.dump"
stack exec -T db psql -U ladder -d restore_check -Atc "select count(*) from \"user\" where name='Smoke'" | grep -x 1
stack exec -T db psql -U ladder -d restore_check -Atc 'select count(*) from earned_days' | grep -x 0
