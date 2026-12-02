# Release Yawmeh on the single-server setup

Use a full commit SHA from `main` with a passing **CI** workflow. GitHub runs the actual production build and a local-fixture browser test. Keep the previous release until the new one is verified.

## One-time setup

From the updated control checkout at `/opt/daywell`, prepare the current-release pointer and install the units. The pointer initially uses the existing build. Leave the checkout and backup directory in place.

```bash
sudo install -d -m 0755 /opt/daywell-releases
sudo install -d -m 0700 -o daywell -g daywell /opt/daywell/backups
sudo ln -sT /opt/daywell /opt/daywell-current
sudo install -m 0644 /opt/daywell/deploy/daywell.service /etc/systemd/system/daywell.service
sudo install -m 0644 /opt/daywell/deploy/daywell-backup.service /etc/systemd/system/daywell-backup.service
sudo systemctl daemon-reload
```

If the pointer already exists, confirm it with `readlink -f /opt/daywell-current` and skip the link creation. Copy the retry settings from `deploy/Caddyfile` into the existing Yawmeh site's `reverse_proxy` block. Keep its hostname, TLS and forwarding configuration.

```bash
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
```

## Each release

Update the **control checkout** for the latest release script. After the first release, the running service uses a separate immutable release directory. The script stages the code, dependencies, build and production preflight before handing off. It keeps recent hashed assets and rolls back the pointer and service if the new release fails the health check.

```bash
cd /opt/daywell
git -c safe.directory=/opt/daywell pull --ff-only origin main
sudo bash deploy/release.sh '<full SHA with passing CI>'
sudo systemctl status daywell --no-pager
sudo journalctl -u daywell -n 50 --no-pager
```

If a release requires a database migration, take a backup first and follow the [December launch instructions](../docs/december-launch.md). The release script does not run migrations. Apply only a backward-compatible migration while the previous release is serving. Plan a maintenance window for incompatible changes.

Caddy holds requests while the upstream is unreachable for up to ten seconds. Once it has handed a request to Node, only GET and HEAD qualify for a retry. A longer shutdown or failed startup can still surface an error on this single-instance setup. [Caddy retry behavior](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#load-balancing)

To check the resulting release and browser crash reports:

```bash
readlink -f /opt/daywell-current
curl -fsS http://127.0.0.1:3001/health
sudo journalctl -u daywell --since today --no-pager | grep -F '[client-error]'
```

## Verify receipt scanning

Run once after deployment from the same release directory and environment as the service. This sends the synthetic receipt in `tests/fixtures` to the configured Gemini model and prints the result code, provider HTTP status when available, model, and elapsed time. The check uses no workspace account or database records. A failed scan exits with status 1.

```bash
sudo systemd-run --wait --pipe --collect \
  --property=User=daywell \
  --property=WorkingDirectory=/opt/daywell-current \
  --property=EnvironmentFile=/etc/daywell/daywell.env \
  /usr/bin/npm run check:receipt
```
