#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

require() {
  local name=$1
  [[ -n ${!name:-} ]] || fail "Set $name in the GitHub production environment."
}

validate_port() {
  local name=$1 value=${!1}
  [[ $value =~ ^[0-9]{1,5}$ ]] && (( 10#$value >= 1 && 10#$value <= 65535 )) ||
    fail "$name must be between 1 and 65535."
}

for name in DEPLOY_HOST DEPLOY_USER DEPLOY_SSH_KNOWN_HOSTS DEPLOY_SSH_PRIVATE_KEY \
  SPRING_DATA_MONGODB_URI SPRING_MAIL_HOST STORE_PUBLIC_URL STORE_MAIL_FROM; do
  require "$name"
done

DEPLOY_SSH_PORT=${DEPLOY_SSH_PORT:-22}
BACKEND_PORT=${BACKEND_PORT:-8080}
SPRING_MAIL_PORT=${SPRING_MAIL_PORT:-587}
SPRING_MAIL_PROTOCOL=${SPRING_MAIL_PROTOCOL:-smtp}
STORE_DEMO_PAYMENT=${STORE_DEMO_PAYMENT:-false}
STORE_SECURE_COOKIE=${STORE_SECURE_COOKIE:-true}

validate_port DEPLOY_SSH_PORT
validate_port BACKEND_PORT
validate_port SPRING_MAIL_PORT
[[ $DEPLOY_HOST =~ ^[A-Za-z0-9][A-Za-z0-9.:-]*$ ]] || fail "DEPLOY_HOST must be a DNS name or IP address."
[[ $DEPLOY_USER =~ ^[A-Za-z_][A-Za-z0-9_.-]*$ ]] || fail "DEPLOY_USER must be a server account name."
[[ $STORE_PUBLIC_URL =~ ^https://[^/@?#[:space:]]+/?$ ]] || fail "STORE_PUBLIC_URL must be an HTTPS origin."
STORE_PUBLIC_URL=${STORE_PUBLIC_URL%/}
[[ $STORE_DEMO_PAYMENT == false && $STORE_SECURE_COOKIE == true ]] ||
  fail "Production requires STORE_DEMO_PAYMENT=false and STORE_SECURE_COOKIE=true."

smtp_auth=false
if [[ -n ${SPRING_MAIL_USERNAME:-}${SPRING_MAIL_PASSWORD:-} ]]; then
  require SPRING_MAIL_USERNAME
  require SPRING_MAIL_PASSWORD
  smtp_auth=true
fi

if [[ -n ${STORE_ADMIN_EMAIL:-}${STORE_ADMIN_PASSWORD:-}${STORE_ADMIN_TOTP_SECRET:-} ]]; then
  require STORE_ADMIN_EMAIL
  require STORE_ADMIN_PASSWORD
  require STORE_ADMIN_TOTP_SECRET
fi

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir "$scratch/release"
git archive HEAD -- backend compose.production.yaml .github/scripts/activate-production.sh |
  tar -xf - -C "$scratch/release"

write_runtime_env() {
  local name value
  for name in SPRING_DATA_MONGODB_URI SPRING_MAIL_HOST SPRING_MAIL_PORT SPRING_MAIL_PROTOCOL \
    SPRING_MAIL_USERNAME SPRING_MAIL_PASSWORD STORE_PUBLIC_URL STORE_MAIL_FROM STORE_SUPPORT_EMAIL \
    STORE_ADMIN_EMAIL STORE_ADMIN_PASSWORD STORE_ADMIN_TOTP_SECRET STORE_SHIPPING_FEE STORE_RETURN_FEE \
    STORE_DEMO_PAYMENT STORE_SECURE_COOKIE; do
    value=${!name:-}
    [[ $value != *$'\n'* && $value != *$'\r'* ]] || fail "$name must be a single-line value."
    if [[ -n $value ]]; then
      printf '%s=%s\n' "$name" "$value"
    fi
  done

  case "$SPRING_MAIL_PROTOCOL" in
    smtp)
      printf 'SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=%s\n' "$smtp_auth"
      printf '%s\n' SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_REQUIRED=true
      ;;
    smtps)
      printf 'SPRING_MAIL_PROPERTIES_MAIL_SMTPS_AUTH=%s\n' "$smtp_auth"
      ;;
    *) fail "SPRING_MAIL_PROTOCOL must be smtp or smtps." ;;
  esac
}

write_runtime_env > "$scratch/release/.env.production.local"
printf 'BACKEND_PORT=%s\nON_A_WEAR_RELEASE=%s\n' "$BACKEND_PORT" "$(git rev-parse HEAD)" > "$scratch/release/.env"
printf '%s\n' "$DEPLOY_SSH_PRIVATE_KEY" > "$scratch/ssh_key"
printf '%s\n' "$DEPLOY_SSH_KNOWN_HOSTS" > "$scratch/known_hosts"

remote_command=$(cat <<'REMOTE'
set -eu
umask 077
root="$HOME/.local/share/onawear-production"
mkdir -p -m 700 "$root"
release=$(mktemp -d "$root/release.XXXXXXXX")
trap 'rm -rf -- "$release"' EXIT
tar -xzf - -C "$release"
bash "$release/.github/scripts/activate-production.sh" "$release"
trap - EXIT
REMOTE
)

tar -czf - -C "$scratch/release" . |
  ssh -T -F /dev/null -p "$DEPLOY_SSH_PORT" -i "$scratch/ssh_key" \
    -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=yes \
    -o GlobalKnownHostsFile=/dev/null -o UserKnownHostsFile="$scratch/known_hosts" \
    -- "$DEPLOY_USER@$DEPLOY_HOST" "$remote_command"
