#!/usr/bin/env bash
# One-time, idempotent: serve blog.buildwithkulshresth.com from /var/www/blog-site (static HTML built by blog-site/build.sh).
# Also makes the admin host redirect http -> https for GET/HEAD, like the main site. Writes its own conf file, so
# services.conf is untouched. Reuses the $seo_force_https map from seo-hosts.conf. Rolls back if `nginx -t` fails.
# Run on the server as root.
set -euo pipefail
CONF=/etc/nginx/conf.d/blog-site.conf
ADMIN=/etc/nginx/conf.d/admin-blog.conf
mkdir -p /var/www/blog-site
CHANGED=0
if [ ! -f "$CONF" ]; then
cat > "$CONF" <<'NGX'
server {
    absolute_redirect off;
    listen 80;
    listen [::]:80;
    server_name blog.buildwithkulshresth.com;
    root /var/www/blog-site;

    if ($seo_force_https) { return 301 https://$host$request_uri; }
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    # One URL per page: no trailing slash, no .html, no /index.html.
    rewrite ^/(.+)/$ /$1 permanent;
    location = /index.html { return 301 /; }
    location ~ ^/(?!404\.html$)(.+)\.html$ { return 301 /$1; }

    location = / { try_files /index.html =404; expires 5m; }
    location = /style.css { expires 1h; }
    location / { try_files $uri $uri.html =404; expires 5m; }

    error_page 404 /404.html;
    location = /404.html { internal; }
}
NGX
CHANGED=1
fi
if [ -f "$ADMIN" ] && ! grep -q seo_force_https "$ADMIN"; then
  cp "$ADMIN" "$ADMIN.bak.$(date +%Y%m%d-%H%M%S)"
  sed -i 's#^\(\s*server_name admin.buildwithkulshresth.com;\)#\1\n    if ($seo_force_https) { return 301 https://$host$request_uri; }#' "$ADMIN"
  CHANGED=1
fi
[ "$CHANGED" = 1 ] || { echo "already present: $CONF"; exit 0; }
if nginx -t 2>&1; then systemctl reload nginx && echo "nginx reloaded"; else
  echo "nginx -t failed: removing $CONF and restoring the admin conf"
  rm -f "$CONF"; LAST=$(ls -t "$ADMIN".bak.* 2>/dev/null | head -1 || true); [ -n "$LAST" ] && cp "$LAST" "$ADMIN"
  nginx -t; exit 1
fi
