# Backup job: pg_dump (matches the db service's major version) plus gpg for
# encryption and rclone for copying backups off the server.
FROM postgres:16-alpine
RUN apk add --no-cache gnupg rclone
