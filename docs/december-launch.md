# December 15 launch checklist

See [Release Yawmeh](../deploy/RELEASING.md) for the staged build, health check, and rollback commands.

## How to turn on automatic sign-up

1. Create a Cloudflare Turnstile widget and restrict it to the Yawmeh hostname. Put its site key in `TURNSTILE_SITE_KEY` and its private key in `TURNSTILE_SECRET_KEY` in the server environment. [Cloudflare Turnstile setup](https://developers.cloudflare.com/turnstile/get-started/)
2. Set `SIGNUP_GUARD_SECRET` to a stable random secret, for example the output of `openssl rand -hex 32`. Share the secret across server instances, and keep it out of Git. Configure SMTP, then back up the database and run `npm run db:init` during deployment.
3. With Launch settings still on **Needs approval**, verify email delivery, signup challenge completion, and both signup methods with test accounts. Choose **Open** in Launch settings or **Resume automatic sign-ups** in the owner dashboard when ready.
4. The owner’s **Pause new sign-ups** button restores manual approval for future registrations. The hourly alerts never change the mode. Removing the Turnstile keys skips that challenge, while production with no `SIGNUP_GUARD_SECRET` refuses new registrations and keeps existing sign-in available.

Email sign-ups and Google sign-ups with third-party mailbox addresses need a verification link. For Gmail and verified Google Workspace addresses, Yawmeh uses Google’s verification. Unverified accounts receive a reminder 24 hours after we send a verification email and are eligible for deletion 48 hours after that original send. If no verification email was sent successfully, delivery is retried for up to seven days before cleanup. [Google email ownership guidance](https://developers.google.com/identity/sign-in/web/backend-auth)

Feature freeze starts after this release. Keep subsequent changes to launch fixes.

## Deploy and start the daily backup

Set `APP_ORIGIN` to the public HTTPS origin and `OWNER_EMAIL` to the address that should receive service alerts. Use the production environment file on the server. Keep credentials out of Git and process arguments.

Take and verify a backup before migrating. From a root shell on the server:

```sh
sudo install -d -m 0700 -o daywell -g daywell /opt/daywell/backups
sudo systemd-run --wait --pipe --collect \
  --property=User=daywell \
  --property=WorkingDirectory=/opt/daywell \
  --property=EnvironmentFile=/etc/daywell/daywell.env \
  /usr/bin/node /opt/daywell/server/scripts/backup.js
```

Verify the exact path printed by the job using `sudo gzip -t '/opt/daywell/backups/<backup-file>.sql.gz'`. Keep this copy until the release is confirmed. After rebuilding the app and before restarting it, run the migration:

```sh
sudo systemd-run --wait --pipe --collect \
  --property=User=daywell \
  --property=WorkingDirectory=/opt/daywell \
  --property=EnvironmentFile=/etc/daywell/daywell.env \
  /usr/bin/node /opt/daywell/server/scripts/migrate.js
sudo systemctl restart daywell
curl --fail --show-error https://yawmeh.me/health
```

Install and run the timer:

```sh
sudo install -m 0644 /opt/daywell/deploy/daywell-backup.service /etc/systemd/system/
sudo install -m 0644 /opt/daywell/deploy/daywell-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start daywell-backup.service
sudo systemctl enable --now daywell-backup.timer
systemctl list-timers daywell-backup.timer
sudo journalctl -u daywell-backup.service -n 30 --no-pager
```

The job uses 03:15 Beirut time plus a randomized delay of up to 10 minutes. It removes matching dumps older than 14 days after a new dump succeeds. The backup directory must remain accessible only to the service account and administrators.

### Optional encrypted off-server copies

1. On the backup server, install the tools with `sudo apt-get install age rclone`. Create a named remote with `sudo -u daywell rclone --config /opt/daywell/backups/rclone.conf config`. Restrict that file to the `daywell` account (mode `0600`). Use a dedicated folder and grant the remote credentials permission to upload, list, and delete files there.
2. On a trusted restore machine, run `age-keygen -o yawmeh-backup.key`. Store that private key securely off the backup server and copy only its public recipient (starting with `age1`). In `/etc/daywell/daywell.env`, set `BACKUP_REMOTE=yawmeh-remote:daily` to your actual remote and folder, `BACKUP_ENCRYPT_TO` to the public recipient, and `RCLONE_CONFIG=/opt/daywell/backups/rclone.conf`. The config path allows the service to refresh its credentials. Leaving `BACKUP_REMOTE` blank keeps local-only backups.
3. Start a test run with `sudo systemctl start daywell-backup.service`. Verify the service log and that the remote has a matching `.sql.gz.age` file. The job retains the newest 14 matching encrypted copies for the configured database. Local backups keep their existing retention.
4. Test a restore on a separate machine with access to the remote and private key. Download a copy to a private temporary directory, decrypt, then run the restore drill below against a scratch database using the decrypted `.sql.gz` file.

```bash
umask 077
restore_dir="$(mktemp -d)"
rclone copyto 'yawmeh-remote:daily/<backup-file>.sql.gz.age' "$restore_dir/backup.sql.gz.age"
age --decrypt --identity /secure/path/yawmeh-backup.key \
  --output "$restore_dir/backup.sql.gz" "$restore_dir/backup.sql.gz.age"
gzip -t "$restore_dir/backup.sql.gz"
```

## Restore into a separate schema first

On a server where the database admin can use the local socket, set `backup` to an actual dump filename. Keep the drill database private.

```bash
set -euo pipefail
backup='/opt/daywell/backups/<backup-file>.sql.gz'
restore_db="yawmeh_restore_$(date -u +%Y%m%d_%H%M%S)"
sudo gzip -t "$backup"
sudo mariadb -e "CREATE DATABASE \`$restore_db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
sudo gzip -dc "$backup" | sudo mariadb --default-character-set=utf8mb4 "$restore_db"
sudo mariadb "$restore_db" -e 'SHOW TABLES; SELECT COUNT(*) AS users FROM users; SELECT COUNT(*) AS transactions FROM entries; SELECT COUNT(*) AS tasks FROM tasks;'
```

Compare counts with those recorded at the backup time before pointing any service at the restored database. Test the restored app with the web server and outbound email disabled before using it to recover production data. Do the recovery in a maintenance window.

## Email authentication and alert checks

The public DNS check on 30 Nov 2026 Beirut time returned `v=DMARC1; p=none;` at `_dmarc.yawmeh.me`. The apex TXT query returned no SPF record. Keep one DMARC record and publish SPF and DKIM only for the confirmed sending domain. The app hostname alone does not identify the domain used by `SMTP_FROM` or the provider's envelope sender.

| Field                                            | Where to get the value                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| SPF TXT at the envelope sender's domain          | Use the SMTP provider's exact SPF value. Merge authorized senders into one record if one exists.                  |
| DKIM at `<selector>._domainkey.<sending domain>` | Use the exact TXT or CNAME target provided by the SMTP dashboard after domain verification.                       |
| DMARC TXT at `_dmarc.yawmeh.me`                  | Existing value is `v=DMARC1; p=none;`. Verify alignment with the configured `From` domain before changing policy. |

For a test registration, send verification, password reset and report emails to a mailbox you control. Use **Show original** or the equivalent header view and check SPF, DKIM and DMARC all pass and that the signed or envelope sender domain aligns with the visible From domain. Confirm the owner receives one signup notification in approval mode and the member receives an approval notice. Set up the outside monitor and use the owner test button to confirm alert delivery. [Owner alert setup](owner-alerts.md)

Privacy policy and terms are **Draft, to be reviewed**. Fill `[COMPANY NAME]` and `[CONTACT EMAIL]`, confirm third-party processing and retention terms, and review both languages before launch. The `[PRICING]` section stays hidden.

## Contact page

The Contact page saves submissions to `contact_messages`. Take a backup before applying the normal `npm run db:init` migration, then confirm the table in the production readiness check. Review submissions under **Owner → Messages**. The migration also adds the account link, optional technical context, and fields for inbox status and in-app replies.

To enable WhatsApp on public Contact and signed-in Help & contact, add the following line to `/etc/daywell/daywell.env` and run `sudo systemctl restart daywell`.

```dotenv
WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS=96181641596
```

Use international digits only. A blank setting hides the links and logs a startup warning in production.

The owner receives a notification when `SMTP_HOST` and `SMTP_FROM` are configured and mail delivery succeeds. The recipient is `OWNER_EMAIL`, then `ADMIN_EMAIL`, then the app’s existing default owner address. Messages remain in the owner inbox if SMTP is unavailable.

Set `MAIL_DAILY_LIMIT` to the provider's daily quota, for example 100 for Resend Free or 300 for Brevo Free. An empty value leaves the app-side cap disabled. Normal email pauses at 80% to reserve room for verification and other critical email. The counter resets at midnight UTC.
