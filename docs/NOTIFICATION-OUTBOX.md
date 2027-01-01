# Notification outbox

## Transactional email presentation

Request acknowledgements, administrator request/reply notifications, customer replies and resolution notices use the shared email-compatible renderer in `src/lib/email/template.ts`. Email verification and password reset use the same visual shell through their existing isolated adapter. The renderer supplies a table-based 600 px layout, inline brand colours, equivalent plain text, escaped customer content, safe multiline formatting and a visible fallback URL for each action.

Administrator request actions link only to the existing protected `/admin/requests/[reference]` route. Account-linked verified customers receive their authorised dashboard request link; guest acknowledgements and replies do not imply dashboard access. `CUSTOMER_REPLY_TO_EMAIL` is optional and must be a verified configured mailbox when present. A no-reply sender is never described as accepting replies. Template changes do not modify outbox dedupe keys, claims, retry state or already-sent rows.

Booking and request actions write their business record and notification row in the same PostgreSQL transaction. Email delivery happens later through `pnpm notifications:process`; a provider outage cannot roll back or remove the customer request.

This outbox is separate from dashboard notification state. The in-app notification centre uses `in_app_notification` and per-user `in_app_notification_read` rows. Reading a dashboard notification never marks an email sent, retries an email or changes an outbox row. See `docs/IN-APP-NOTIFICATIONS.md`.

## Delivery model

The worker processes `BOOKING_CREATED`, `BOOKING_CUSTOMER_ACK`, `REQUEST_ADMIN_REPLY`, `REQUEST_CUSTOMER_REPLY` and `REQUEST_RESOLVED`. It claims one eligible row inside a transaction with `FOR UPDATE SKIP LOCKED`, changes it to `processing`, increments the attempt count, and commits the claim before contacting Resend. A second worker skips that claim. Stale claims become eligible again after 15 minutes.

New requests enqueue `BOOKING_CREATED` for the configured inbox and `BOOKING_CUSTOMER_ACK` for the customer. Resend receives the unique outbox dedupe key as its idempotency key. A valid provider ID is required for acceptance. The restricted worker log records `ticket_mail_accepted` with that ID. A failure records a bounded category, HTTP status and approved machine code where available, schedules exponential backoff and becomes `failed` after five attempts. Check delivery separately in Resend. No address, message or token belongs in worker logs.

Before claiming new work, the worker recovers claims that have remained `processing` for more than 15 minutes. A stale claim below five attempts becomes retryable and may use its remaining bounded attempt. A stale claim already at five attempts becomes terminally `failed`, clears its processing timestamp and records only `stale-claim-exhausted`. A terminal `BOOKING_CREATED` claim also marks the booking notification state failed. Recovery and selection run inside the same row-locking transaction, and delivery retains the original Resend idempotency key.

Guest administrator responses are emailed to the address saved with the request and contain no dashboard link. Verified account customers receive a dashboard link. Internal notes never enter an email projection. `CUSTOMER_REPLY_TO_EMAIL` is optional; when absent, customer messages omit Reply-To.

## Required configuration

```env
DATABASE_URL=postgresql://...
RESEND_API_KEY=...
BOOKING_NOTIFICATION_EMAIL=...
BOOKING_FROM_EMAIL="BoomoTech <noreply@send.boomotech.com.au>"
CUSTOMER_REPLY_TO_EMAIL=
SITE_URL=https://boomotech.com.au
```

## Operator commands

For local development with no inherited DATABASE_URL the scripts load Next development files before importing the database. Production must use the protected service environment. `pnpm notifications:check` does not claim any work. `pnpm notifications:process` sends **all eligible work up to the batch limit**, so inspect the queue and approve recipients first. Never use a live queue as a smoke test.

Read-only aggregate check in the intended database:

```sql
SELECT kind, status, attempts, count(*) AS total
FROM notification_outbox GROUP BY kind, status, attempts ORDER BY kind, status, attempts;
```

For older terminal failures, pause the timer under an approved maintenance window and wait for any running service to finish. Reconcile the exact row and original key against Resend Logs/Emails first. Exclude accepted, uncertain and already-sent messages. Idempotency expires at the provider, so never bulk replay a backlog. For a confirmed unsent failed row only, use a parameterised transaction targeting that row ID and kind with status = 'failed', reset attempts to zero, set status = 'retry', next_attempt_at = now(), processing_started_at = NULL and last_error = NULL. Retain the existing dedupe key. Check exactly one row changed before committing. Verify the next worker result and provider ID before resuming normal processing. A missing historical acknowledgement is not a failed row and requires separate review.

Run the preflight without sending email:

```bash
cd /var/www/boomotech
sudo systemd-run --wait --pipe --collect -p User=boomotechhost -p WorkingDirectory=/var/www/boomotech -p EnvironmentFile=/var/www/boomotech/.env.production -p Environment=NODE_ENV=production /var/www/boomotech/node_modules/.bin/tsx scripts/check-notification-worker.ts
```

The check validates the required delivery variables, PostgreSQL URL, database connection and required outbox columns. It never sends email or prints the database URL, API key, passwords or customer data. The real worker repeats the delivery-variable validation before it can claim a row, and the systemd service runs the complete preflight as `ExecStartPre`.

Run one batch manually after the unit is installed:

```bash
cd /var/www/boomotech
sudo systemctl start boomotech-notification-worker.service
sudo journalctl -u boomotech-notification-worker.service -n 100 --no-pager
```

The reviewed systemd unit uses `EnvironmentFile=/var/www/boomotech/.env.production` and executes the project-local `node_modules/.bin/tsx` directly. It intentionally does not start through pnpm/Corepack, so `ProtectHome=true` does not require writable pnpm/Corepack state under the service user's home. Do not source the secret environment file into a shared shell history.

After merging and deploying the migration, install the reviewed units. The default installer validates Node.js, the project-local `tsx` runtime and the preflight as `boomotechhost`, then leaves the timer disabled:

```bash
cd /var/www/boomotech
sudo chown boomotechhost:boomotechhost /var/www/boomotech/.env.production
sudo chmod 0600 /var/www/boomotech/.env.production
sudo -u boomotechhost editor /var/www/boomotech/.env.production
sudo ./scripts/server/install-notification-worker.sh
sudo systemctl start boomotech-notification-worker.service
sudo journalctl -u boomotech-notification-worker.service -n 100 --no-pager
sudo systemctl enable --now boomotech-notification-worker.timer
sudo systemctl status boomotech-notification-worker.timer
```

For reviewed automated installation, `sudo ./scripts/server/install-notification-worker.sh --enable-now` may enable and start the timer after the same preflight. The installer never directly starts the worker service. Use `--enable-now` only when the migration, sender, recipient and queued work have already been reviewed.

Review `/var/www/boomotech/.env.production` before installation. Create it from the documented variable list if it does not exist; never overwrite an existing production environment file.

## Monitoring and recovery

The daily host monitor reports timer enabled/active state, the latest systemd worker result, and aggregate pending, retrying, permanently failed and oldest-active values. It never prints notification content or customer details. Use the reconciliation procedure above for terminal failures.

Rollback the timer without changing request data:

```bash
sudo systemctl disable --now boomotech-notification-worker.timer
sudo rm -f /etc/systemd/system/boomotech-notification-worker.service /etc/systemd/system/boomotech-notification-worker.timer
sudo systemctl daemon-reload
```

Do not roll back migration `0004` while rows or application code depend on its retry columns. Application rollback should retain the additive columns until a separately reviewed data migration is prepared.
