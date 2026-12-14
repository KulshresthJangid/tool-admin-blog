#!/usr/bin/env bash
# One-time, idempotent: proxy /blog-api/ -> 127.0.0.1:3010. Run on the server as root.
# Backs up the config first and restores it if `nginx -t` fails.
set -euo pipefail
CONF=/etc/nginx/conf.d/services.conf
if grep -qF 'location ^~ /blog-api/' "$CONF"; then echo "already present"; exit 0; fi
BAK="$CONF.bak.$(date +%Y%m%d-%H%M%S)"; cp "$CONF" "$BAK"; echo "Backup: $BAK"
BLOCK=$(mktemp)
cat > "$BLOCK" <<'NGX'
    # ===== BLOG API: blogDB posts (public GET /v1/posts, admin under /v1/admin) =====
    # ^~ beats the brand-slug regex locations. Trailing slash on proxy_pass strips the prefix.
    location = /blog-api { return 301 /blog-api/health; }
    location ^~ /blog-api/ {
        proxy_pass         http://127.0.0.1:3010/;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto https;
        client_max_body_size 3m;
    }

NGX
LINE=$(grep -n -m1 'location /_next/ {' "$CONF" | cut -d: -f1)
[ -n "$LINE" ] || { echo "anchor not found"; exit 1; }
sed -i "$((LINE-1))r $BLOCK" "$CONF"; rm -f "$BLOCK"
if nginx -t 2>&1; then systemctl reload nginx && echo "nginx reloaded"; else cp "$BAK" "$CONF"; echo "nginx -t failed, restored $BAK"; exit 1; fi
