# Runbook

Staging and production run as two Compose stacks, `zk-staging` and `zk-production`. Passwords, TLS keys, and the Sentry DSN stay on the server. They are not in git.

## Deploy

1. On the server, copy `infra/env/staging.env.example` to `infra/env/staging.env`, or the production example to `infra/env/production.env`.
2. Replace every `replace-this` value. Use a different database password and different JWT secrets for each stack. `ADMIN_ORIGIN` is the dashboard origin the browser uses. Add another origin after a comma if a second host needs access.
3. Point `BACKUP_OFFSITE` at storage that is not the same disk as the database. An empty `SENTRY_DSN` leaves error reporting off.
4. For production, put the real certificate at `infra/certs/fullchain.pem` and the private key at `infra/certs/privkey.pem`.
5. From the repo root, run `sh infra/deploy.sh staging` or `sh infra/deploy.sh production`.

The script refuses an env file that still has placeholders. Staging without a certificate gets a 30-day self-signed certificate. Production stops until a real certificate is present. Staging also runs the database migrations and the demo seed. Production does not seed.

The demo seed is the existing staff, three Lahore zones, three riders, and thirty customers. Change the demo staff passwords before anyone else can open the site. WhatsApp stays on the fake provider until the client provides a number and the matching env values.

Nginx listens on ports 80 and 443, redirects HTTP to HTTPS, and sends logs to the container output. Docker keeps five log files of 10 MB each. `infra/logrotate/zk.conf` is for backup logs if they are written on the host.

## Rollback

1. `docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env ps` and note the running image ids.
2. Check out the previous git revision.
3. Run `sh infra/deploy.sh staging` again. Use `zk-production` and `infra/env/production.env` for production.
4. If the new database migration cannot be reversed, restore the backup from before the deploy (below) instead of starting the new stack.

Do not point both stacks at the same database volume.

## Restore

Backups run daily. A failed attempt is tried again an hour later. Each backup is a folder with `db.sql`, the file store under `files/`, and `SHA256SUMS`. The same folder is copied to `BACKUP_OFFSITE`.

Check a backup without writing it into the database:

```sh
node infra/scripts/restore.mjs /path/to/backup /tmp/zk-restore
```

This stops if a file does not match its checksum.

Apply a checked backup to the stack database:

```sh
docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env stop api admin
docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env exec -T backup node /scripts/restore.mjs /offsite/FOLDER /tmp/zk-restore --apply
docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env exec -T backup sh -c 'rm -rf /minio/* && cp -a /tmp/zk-restore/files/. /minio/'
docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env start api admin
```

`--apply` loads `db.sql` with `psql` and stops on the first error. Restore a copy of production onto staging before trusting a backup you have not applied before.

## Disaster recovery

A lost server is rebuilt from the latest offsite backup folder (`db.sql`, `files/`, `SHA256SUMS`) using the restore steps above. Then open `/health`, then the dashboard. Backups are daily, so the recovery point is the last successful day. The plan does not set a recovery-time target.

Production traffic enters only through nginx on TLS. The API port is not published on the host. Restore `FIELD_ENCRYPTION_KEY` with the other secrets. Without that key, sealed phone numbers, addresses, and payment references will not open.

## Rotate secrets

1. Generate a new database password, JWT access secret, and JWT refresh secret. Each secret must be at least 32 characters. Keep the current field encryption key. A new key does not re-seal rows already stored, and those rows will not open.
2. Put them in the stack env file. Change the Postgres password in the running database to the same value before recreating the API container.
3. Restart that stack with `sh infra/deploy.sh staging` (or production). Existing sign-in sessions stop working, so staff sign in again.
4. To rotate the MinIO password, update `MINIO_ROOT_PASSWORD` and the MinIO service together, then restart the stack.
5. To rotate the TLS key, replace the two files in `infra/certs/` and restart nginx: `docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env restart nginx`.
6. A new Sentry DSN is `SENTRY_DSN` in the env file. Leave it blank to turn reporting off. Restart the API after changing it.

## Common incidents

**The site does not open.** `docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env ps`. If nginx is up and the API is not, read `docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env logs api --tail 100`. The API refuses to start when a required setting is missing or a secret is shorter than 32 characters.

**`/health` is failing.** The uptime container logs `health check failed` when the database or Redis check is not ok. Check the postgres and redis containers, then the API logs. A disk-full volume is the usual cause of a database that will not accept connections.

**Staff are locked out of sign-in.** Sign-in and token refresh allow 20 requests a minute from one address. Webhooks allow 600 a minute. The counter is kept in that API process and clears after a minute, or when the API restarts. A `429` response is this limit.

**Uploads fail.** The file bucket is created by the `minio-init` container. If it did not finish, run `docker compose -p zk-staging -f infra/compose.yml --env-file infra/env/staging.env logs minio-init`. Objects are stored in MinIO and a download link lasts 15 minutes.

**WhatsApp is silent.** Staging uses the fake provider until `WHATSAPP_PROVIDER=meta` and the access token, phone number id, app secret, and verify token are set. Those values come from the client's Meta app. Do not invent them.

**A deploy was refused.** The env file still contains `replace-this`, or production has no certificate files.
