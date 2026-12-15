#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
REMOTE_DIR="/opt/aider"

echo "==> Building @jf/aider-broker"
pnpm --filter @jf/aider-broker build

echo "==> Installing bundle to ${REMOTE_DIR}/broker.cjs"
sudo install -o jeremy -g jeremy -m 644 \
  "${REPO_ROOT}/apps/aider-broker/dist/index.cjs" \
  "${REMOTE_DIR}/broker.cjs"

echo "==> Restarting aider-broker"
sudo systemctl restart aider-broker
sleep 1
systemctl is-active aider-broker

echo "==> Smoke test"
# /health is public: no secret needed (and none on this command line).
curl -sf http://localhost:8787/health && echo

# The secret belongs in a root-only env file, not in the world-readable unit.
UNIT=/etc/systemd/system/aider-broker.service
ENV_FILE=/etc/aider/broker.env
if sudo grep -q 'AIDER_PI_SHARED_SECRET=' "${UNIT}"; then
  echo "WARNING: ${UNIT} holds the shared secret and is world-readable. See the README." >&2
fi
if [ -f "${ENV_FILE}" ] && [ "$(stat -c '%a' "${ENV_FILE}")" != "600" ]; then
  echo "WARNING: ${ENV_FILE} should be mode 600 (chmod 600 ${ENV_FILE})." >&2
fi
echo "Deployed OK"
