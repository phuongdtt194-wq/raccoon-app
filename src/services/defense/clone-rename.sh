# Đổi tên web ngay trên droplet đang chạy (chế độ Subdomain). Raccoon gửi qua SSH, không để lại file trên máy.
# Raccoon đặt sẵn: OLD NEW-DOMAIN EMAIL WWW IP MODE STAMP. Chạy lại nhiều lần vẫn an toàn.
C=/etc/caddy/Caddyfile
R=/var/www/html
WP="wp --allow-root --path=$R"
say() { echo "RC:$1"; }
die() { echo "RCERR:$1:$2"; exit "$1"; }

command -v caddy >/dev/null && [ -f "$C" ] || die 20 "Caddy"
command -v wp >/dev/null && [ -f "$R/wp-config.php" ] || die 20 "WordPress ($R)"
[ -S /run/php/php8.3-fpm.sock ] || die 20 "PHP 8.3"
CUR=$($WP option get siteurl 2>/dev/null | sed -E 's#^https?://##; s#[/:].*$##')
case "$CUR" in "$OLD"|"www.$OLD"|"$DOMAIN") ;; *) die 21 "${CUR:-?}" ;; esac
# Máy còn phục vụ domain khác thì dừng, vì Caddyfile sẽ được ghi lại
HOSTS=$(caddy adapt --adapter caddyfile --config "$C" 2>/dev/null | grep -o '"host":\[[^]]*\]' | grep -oE '[a-zA-Z0-9.-]+\.[a-zA-Z0-9-]+' | sort -u)
OTHER=$(echo "$HOSTS" | grep -vxF -e "$OLD" -e "www.$OLD" -e "$DOMAIN" -e "www.$DOMAIN" | tr '\n' ' ')
[ -z "${OTHER// /}" ] || die 23 "$OTHER"
[ "$MODE" = "check" ] && { say "check"; exit 0; }

exec 9>/run/raccoon-rename.lock
flock -w 240 9 || die 24 "lock"

# 1. Sao lưu
DUMP=/root/raccoon-$OLD-$STAMP.sql.gz
if [ ! -s "$DUMP" ]; then
  set -o pipefail
  $WP db export - 2>/dev/null | gzip > "$DUMP.tmp" && mv "$DUMP.tmp" "$DUMP" || { rm -f "$DUMP.tmp"; die 26 "database"; }
  chmod 600 "$DUMP"
fi
if ! grep -q "^https://$DOMAIN {" "$C"; then cp "$C" /root/Caddyfile.bak || die 26 "Caddyfile"; fi
say "backup"

# 2. Ghi lại Caddyfile (cùng mẫu với clone-fixup.sh)
__CADDY__
# Domain cũ vẫn được máy này chuyển sang tên mới trong lúc DNS / 301 trên Cloudflare chưa cập nhật kịp
for H in "$OLD" "www.$OLD"; do
  echo "$HOSTS" | grep -qxF "$H" && printf '\nhttps://%s {\n    redir https://%s{uri} permanent\n}\n' "$H" "$DOMAIN" >> "$C"
done
V=$(caddy validate --adapter caddyfile --config "$C" 2>&1) || { cp /root/Caddyfile.bak "$C"; die 22 "$(echo "$V" | tail -n 1 | cut -c1-200)"; }
say "caddy"

# 3. Đổi địa chỉ trong database theo URL đầy đủ (không đụng tiêu đề, chữ trong bài)
rep() {
  $WP search-replace "$1" "$2" --all-tables --skip-columns=guid --report-changed-only >/tmp/raccoon-rename.out 2>&1 && return 0
  M=$(tail -n 1 /tmp/raccoon-rename.out | cut -c1-200)
  gunzip -c "$DUMP" | $WP db import - >/dev/null 2>&1
  cp /root/Caddyfile.bak "$C"
  die 27 "$M"
}
rep "https://$OLD" "https://$DOMAIN"
rep "http://$OLD" "https://$DOMAIN"
rep "https:\\/\\/$OLD" "https:\\/\\/$DOMAIN"
rep "http:\\/\\/$OLD" "https:\\/\\/$DOMAIN"
rep "//www.$OLD" "//$DOMAIN"
rep "\\/\\/www.$OLD" "\\/\\/$DOMAIN"
$WP cache flush >/dev/null 2>&1
say "db"

# 4. Chờ DNS trỏ đúng rồi mới khởi động lại web server (SSL lấy được ngay lần đầu)
for i in $(seq 36); do
  resolvectl flush-caches >/dev/null 2>&1
  getent ahostsv4 "$DOMAIN" | grep -qF "$IP" && break
  sleep 5
done
systemctl restart caddy || die 28 "restart"
say "restart"
