# @jf/aider-broker

Small backend service that runs on the Raspberry Pi behind the Cloudflare Tunnel from
ticket 5. Receives chat requests from `apps/aider`'s `/api/chat` route for whichever
local Ollama model the client selected (fast or capable), optionally executes a curated
Postgres-backed tool on the model's behalf when it asks for one (e.g. workout history),
and streams the reply back as NDJSON.

## Endpoints

- `GET /health` — public liveness check: `{ ok, service, models }`, nothing about anyone's data.
- `POST /v1/chat` — signed by Aider, streams `BrokerStreamEvent` NDJSON lines.

The contract (models, tools, request body, stream events) lives in `@jf/aider-protocol`,
shared with `apps/aider`.

### Signed requests

Aider never sends the shared secret. It signs each chat request with it
(`@jf/aider-protocol/sign`): an HMAC-SHA256 over the timestamp, the session's user id and
the exact body, in the `x-aider-user-id`, `x-aider-timestamp` and `x-aider-signature`
headers. The broker refuses a request whose signature doesn't match or whose timestamp is
more than a minute off, so a request seen in transit can't be replayed later or turned
into one for another user or another question. Keep the Pi's clock synced (NTP).

## The secret on the Pi

`AIDER_PI_SHARED_SECRET` (and `DATABASE_URL`) go in a root-only env file, not in the
systemd unit, which is world-readable:

```bash
sudo install -d -m 755 /etc/aider
sudo install -m 600 /dev/null /etc/aider/broker.env
sudoedit /etc/aider/broker.env   # AIDER_PI_SHARED_SECRET=… and DATABASE_URL=…
```

In `/etc/systemd/system/aider-broker.service`, replace the `Environment=` lines that hold
them with `EnvironmentFile=/etc/aider/broker.env`, then
`sudo systemctl daemon-reload && sudo systemctl restart aider-broker`. The deploy script
warns while the unit still holds the secret.

## Deploying to the Pi

This service only ever runs on the Pi itself, so "deploying" is a local build + file
replace + systemd restart (see `scripts/deploy.sh`):

```bash
pnpm --filter @jf/aider-broker deploy
```

**Port 8787 is load-bearing** — `/etc/cloudflared/config.yml`'s tunnel ingress points at
`http://localhost:8787`. Do not change `PI_PORT` without also updating that file and
restarting `cloudflared`.
