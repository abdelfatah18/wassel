#!/bin/sh
# نسخة احتياطية من قاعدة البيانات والصور. شغّله يدويًا أو من cron كل يوم.
set -e
cd "$(dirname "$0")"
set -a; . ./.env; set +a
STAMP=$(date +%F_%H%M)
mkdir -p backups
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "backups/db_$STAMP.sql.gz"
docker compose exec -T backend tar czf - -C /app/media . > "backups/media_$STAMP.tar.gz" || true
# بنحتفظ بآخر 14 يوم بس
find backups -type f -mtime +14 -delete
echo "تم: backups/db_$STAMP.sql.gz"
