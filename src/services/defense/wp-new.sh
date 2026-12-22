#!/bin/bash
# Chạy 1 lần khi droplet WordPress mới (bản cài sẵn của DigitalOcean) khởi động lần đầu: làm thay bước hỏi đáp /root/wp_setup.sh.
# Không chứa mật khẩu: mật khẩu admin sinh ngẫu nhiên ngay trên máy rồi bỏ, Raccoon đặt lại qua SSH khi người dùng bấm lấy.
DOMAIN="__DOMAIN__"
EMAIL="__EMAIL__"
WWW="__WWW__"
ADMIN="__ADMIN__"
LOG=/root/wp-new.log
WP="wp --allow-root --path=/var/www/html"
export HOME=/root

# 1. Chờ script khởi động của DigitalOcean (001_onboot) xong: việc cuối của nó là bật trang "setup pending".
for i in $(seq 90); do
  cmp -s /etc/caddy/Caddyfile.setup-pending /etc/caddy/Caddyfile && systemctl is-active -q mysql && ! grep -q "put your unique phrase here" /var/www/wordpress/wp-config.php && break
  sleep 2
done
sleep 5

# 2. Bật WordPress, bỏ trình cài đặt ở bước đăng nhập root.
if [ -d /var/www/wordpress ]; then
  mv /var/www/html /var/www/html.old 2>/dev/null
  mv /var/www/wordpress /var/www/html
fi
cp /etc/skel/.bashrc /root/.bashrc
if ! command -v wp >/dev/null; then
  for i in 1 2 3 4 5; do
    curl -fsSL --max-time 60 https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar -o /usr/bin/wp && break
    sleep 5
  done
  chmod +x /usr/bin/wp
fi
INSTALL=$($WP core install --url="https://$DOMAIN" --title="$DOMAIN" --admin_user="$ADMIN" --admin_email="$EMAIL" --admin_password="$(openssl rand -hex 24)" --skip-email 2>&1 | tail -n 1)
$WP rewrite structure '/%postname%/' >/dev/null 2>&1
$WP plugin install wp-fail2ban --activate >/dev/null 2>&1
chown -Rf www-data:www-data /var/www/html

# 3. Cấu hình web server.
__CADDY__

__FINISH__

# 5. Ghi kết quả.
{
  date
  echo "domain: $DOMAIN"
  echo "install: $INSTALL"
  echo "caddy: $(systemctl is-active caddy)"
  echo "mysql: $(systemctl is-active mysql)"
  echo "php:   $(systemctl is-active php8.3-fpm)"
  echo "siteurl: $($WP option get siteurl 2>&1)"
} > "$LOG" 2>&1
