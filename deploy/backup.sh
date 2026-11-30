#!/bin/sh
# Nightly backups of the database and uploaded files.
#   backup.sh now    take one backup immediately
#   backup.sh loop   (container default) back up daily at BACKUP_HOUR, keep BACKUP_KEEP_DAYS days
#
# BACKUP_PASSPHRASE  encrypt every backup (gpg, AES-256) before it touches disk
# BACKUP_REMOTE      rclone destination (e.g. "offsite:my-bucket/school"); each new
#                    backup is uploaded there and copies older than
#                    BACKUP_REMOTE_KEEP_DAYS are pruned. Configure the remote with
#                    RCLONE_CONFIG_<NAME>_* variables in .env (see docs/DEPLOY.md).
set -eu
set -o pipefail

BACKUP_REMOTE_KEEP_DAYS=${BACKUP_REMOTE_KEEP_DAYS:-30}
export GNUPGHOME=/tmp/gnupg

if [ -n "${BACKUP_REMOTE:-}" ] && [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "BACKUP_REMOTE is set but BACKUP_PASSPHRASE is empty: refusing to upload unencrypted backups." >&2
  exit 2
fi

# stdin -> $1, encrypted when a passphrase is configured (the passphrase is read
# from fd 3 so it never appears in the process list).
store() {
  if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
    mkdir -p -m 700 "$GNUPGHOME"
    gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 \
      --symmetric --cipher-algo AES256 --output "$1" 3<<EOF
$BACKUP_PASSPHRASE
EOF
  else
    cat > "$1"
  fi
}

backup() {
  stamp=$(date -u +%Y%m%d-%H%M%S)
  ext=""
  [ -n "${BACKUP_PASSPHRASE:-}" ] && ext=".gpg"
  db="db-$stamp.dump$ext"
  media="media-$stamp.tar.gz$ext"

  pg_dump --format=custom --no-owner | store "/backups/$db.partial"
  mv "/backups/$db.partial" "/backups/$db"
  tar -czf - -C /media . | store "/backups/$media.partial"
  mv "/backups/$media.partial" "/backups/$media"

  find /backups -name 'db-*.dump*' ! -name '*.partial' -mtime +"$BACKUP_KEEP_DAYS" -delete
  find /backups -name 'media-*.tar.gz*' ! -name '*.partial' -mtime +"$BACKUP_KEEP_DAYS" -delete
  find /backups -name '*.partial' -mmin +720 -delete  # leftovers of interrupted runs

  if [ -n "${BACKUP_REMOTE:-}" ]; then
    rclone copy /backups "$BACKUP_REMOTE" --include "$db" --include "$media"
    rclone delete "$BACKUP_REMOTE" --min-age "${BACKUP_REMOTE_KEEP_DAYS}d" \
      --include 'db-*.dump*' --include 'media-*.tar.gz*'
    where="local + $BACKUP_REMOTE"
  else
    where="local only (set BACKUP_REMOTE to copy off the server)"
  fi
  date -u +%s > /backups/.last-success
  echo "backup $stamp done${ext:+ (encrypted)}: $(du -h "/backups/$db" | cut -f1) database, $(du -h "/backups/$media" | cut -f1) files; $where"
}

case "${1:-now}" in
  now) backup ;;
  loop)
    last=""
    # A fresh install gets its first backup now instead of waiting for BACKUP_HOUR.
    if [ ! -f /backups/.last-success ]; then
      backup || echo "backup FAILED" >&2
    fi
    while true; do
      today=$(date -u +%Y-%m-%d)
      if [ "$(date -u +%H)" -ge "$BACKUP_HOUR" ] && [ "$last" != "$today" ]; then
        backup || echo "backup FAILED" >&2
        last=$today
      fi
      sleep 300
    done ;;
  # Container health: unhealthy when the last successful backup is over 26 hours old.
  check)
    [ -f /backups/.last-success ] || { echo "no successful backup yet" >&2; exit 1; }
    age=$(( $(date -u +%s) - $(cat /backups/.last-success) ))
    [ "$age" -lt 93600 ] || { echo "last successful backup was $((age / 3600)) hours ago" >&2; exit 1; } ;;
  *) echo "usage: backup.sh now|loop|check" >&2; exit 2 ;;
esac
