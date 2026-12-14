# Set up Yawmeh owner alerts

## Connect SMTP

1. Create a transactional email account, such as Brevo. Add `yawmeh.me` as a sending domain, add `no-reply@yawmeh.me` as a sender, and generate an SMTP key. Copy the SMTP login and key from the SMTP page. [Brevo SMTP setup](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP)
2. In the DNS dashboard for `yawmeh.me`, add the records the provider shows for your account. Copy the actual values before changing any records. [Brevo domain authentication](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC)

   | Record                 | What to add                                                                                                                                                                                                                                                                                                                  |
   | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | DKIM                   | Copy each TXT or CNAME name and value from the provider. The names ending in `._domainkey` and their targets are specific to the sending setup.                                                                                                                                                                              |
   | SPF                    | Brevo’s shared relay does not require a new SPF record on `yawmeh.me` for domain authentication. For a dedicated IP or another provider that sends using `yawmeh.me` as the envelope sender, use the provider’s exact SPF value. If an SPF record exists at that name, merge the authorized senders into that single record. |
   | Verification and DMARC | Add the provider’s verification TXT record when requested. At `_dmarc.yawmeh.me`, keep one DMARC TXT record and make any provider-requested changes to that record.                                                                                                                                                          |

3. Set these values in `/etc/daywell/daywell.env`. Use your provider’s values if you choose a different relay.

   ```dotenv
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your-brevo-smtp-login
   SMTP_PASSWORD=your-brevo-smtp-key
   SMTP_FROM="Yawmeh <no-reply@yawmeh.me>"
   ALERTS_ENABLED=true
   ALERT_EMAIL=
   ALERT_DAILY_SUMMARY=false
   ```

   Port 587 uses STARTTLS in production. Leave `ALERT_EMAIL` empty to use `OWNER_EMAIL`. Enable `ALERT_DAILY_SUMMARY=true` for the 08:00 Beirut summary. The daily backup freshness check also runs at 08:00.

4. Back up the database and apply `npm run db:init` as part of your next deployment. After restarting `daywell`, open **Settings → Owner alerts → Send test alert**. Confirm **Sent**, then check that the message arrives. In the received message, open **Show original** and check the SPF, DKIM and DMARC results and the domains they apply to.

Per Beirut day, Yawmeh sends up to 20 critical alerts and five browser reports, with one overflow notice for each budget. The optional daily summary is separate. Identical problems are throttled for an hour. The service and backup timer share the persistent alert claims under `/opt/daywell/backups/.alerts`. The test button uses the same daily cap. If SMTP is unavailable, use the service journal and the external monitor below.

## Add an outside monitor

1. In UptimeRobot, add an **HTTP(s)** monitor for `https://yawmeh.me/health` at a five-minute interval. [Create an UptimeRobot monitor](https://help.uptimerobot.com/en/articles/11358364-how-to-create-your-first-monitor-on-uptimerobot-quick-setup-guide)
2. Add your email as an alert contact, confirm it, and enable it for the monitor. Check that the monitor reports **Up**. `/health` returns 503 when Yawmeh cannot reach MySQL, so the monitor also detects database outages.

The outside monitor delivers outage notices through its own email service. Its HTTP check covers Yawmeh and MySQL. Use the owner test button and service journal to check Yawmeh’s SMTP delivery.

## Read the logs

```bash
journalctl -u daywell -n 200 --no-pager | grep -E '\[alert\]|API error|client-error'
journalctl -u daywell-backup -n 100 --no-pager
```

Set `MAIL_DAILY_LIMIT` to the provider's daily quota, for example 100 for Resend Free or 300 for Brevo Free. An empty value leaves the app-side cap disabled. Normal email pauses at 80% to reserve room for verification and other critical email. The counter resets at midnight UTC.
Add a separate UptimeRobot monitor for /health/mail. It reports an unhealthy status when the quota is reached or after five consecutive failed SMTP sends.
