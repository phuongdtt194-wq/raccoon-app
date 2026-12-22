#!/bin/bash
# Chạy 1 lần khi droplet clone (tạo từ snapshot) khởi động lần đầu.
# Raccoon thay __DOMAIN__, __EMAIL__, __WWW__ trước khi gửi. Không chứa mật khẩu / token.

DOMAIN="__DOMAIN__"
EMAIL="__EMAIL__"
WWW="__WWW__"
LOG=/root/clone-fixup.log

# Chờ script khởi động của bản cài sẵn DigitalOcean (001_onboot) sửa xong.
for i in $(seq 60); do
  grep -q "wp_setup.sh" /root/.bashrc 2>/dev/null && break
  sleep 2
done
sleep 10

# 1. Bỏ trình cài đặt ở bước đăng nhập root.
cp /etc/skel/.bashrc /root/.bashrc

# 2. Cấu hình web server cho domain mới.
HTTP_NAMES="http://$DOMAIN"
WWW_BLOCK=""
if [ "$WWW" = "1" ]; then
  HTTP_NAMES="http://$DOMAIN, http://www.$DOMAIN"
  WWW_BLOCK="https://www.$DOMAIN {
    redir https://$DOMAIN{uri} permanent
}"
fi
cat > /etc/caddy/Caddyfile <<EOF
{
    email $EMAIL
}

$HTTP_NAMES {
    redir https://$DOMAIN{uri} permanent
}

$WWW_BLOCK

https://$DOMAIN {
    root * /var/www/html
    php_fastcgi unix//run/php/php8.3-fpm.sock
    file_server

    encode gzip

    try_files {path} {path}/ /index.php?{query}

    @blocked {
        path */xmlrpc.php
        path */.git/*
        path */wp-config.php
    }
    respond @blocked 403

    @upload_php path_regexp upload_php (?i)/(uploads|media|files|cache)/.*\.(php|php[0-9]+|phtml|phar|phps|pht)\$
    respond @upload_php 403
}
EOF

# 3. Đổi domain trong database (chỉ thay chuỗi domain, không đụng tiêu đề hay nội dung khác).
WP="wp --allow-root --path=/var/www/html"
OLD_DOMAIN=$($WP option get siteurl 2>/dev/null | sed -E 's#^https?://##; s#/.*$##')
REPLACED="skipped"
if [ -n "$OLD_DOMAIN" ] && [ "$OLD_DOMAIN" != "$DOMAIN" ]; then
  REPLACED=$($WP search-replace "$OLD_DOMAIN" "$DOMAIN" --all-tables --skip-columns=guid --report-changed-only 2>&1 | tail -n 1)
  $WP cache flush >/dev/null 2>&1
fi

# 4. Chờ DNS trỏ về máy này rồi mới bật web server, để lấy SSL ngay lần đầu (tối đa 3 phút).
MYIP=$(curl -s --max-time 5 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address)
NS="__NS__"
dns_ok() {
  if [ -n "$NS" ] && command -v dig >/dev/null; then dig +short +time=2 +tries=1 A "$1" @"$NS" | grep -qxF "$MYIP"
  else resolvectl flush-caches >/dev/null 2>&1; getent hosts "$1" | grep -qF "$MYIP"; fi
}
for i in $(seq 90); do
  dns_ok "$DOMAIN" && { [ "$WWW" != "1" ] || dns_ok "www.$DOMAIN"; } && break
  sleep 2
done
systemctl restart caddy

# Cổng SSH riêng để Raccoon vào đổi tên web (chế độ Subdomain)
__SSH__

# 5. Ghi kết quả.
{
  date
  echo "domain: $DOMAIN"
  echo "old domain: $OLD_DOMAIN"
  echo "search-replace: $REPLACED"
  echo "caddy: $(systemctl is-active caddy)"
  echo "mysql: $(systemctl is-active mysql)"
  echo "php:   $(systemctl is-active php8.3-fpm)"
  echo "siteurl: $($WP option get siteurl 2>&1)"
  echo "posts+pages: $($WP post list --post_type=post,page --format=count 2>&1)"
} > "$LOG" 2>&1
