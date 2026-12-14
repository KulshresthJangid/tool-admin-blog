#!/usr/bin/env bash
# One-time, idempotent: serve admin.buildwithkulshresth.com from the tool-admin-blog service (127.0.0.1:3010).
# Writes its own file, so services.conf is untouched. Wildcard DNS/TLS already point *.buildwithkulshresth.com at this
# nginx; a named server_name beats the default_server. Rolls back if `nginx -t` fails. Run on the server as root.
set -euo pipefail
CONF=/etc/nginx/conf.d/admin-blog.conf
[ -f "$CONF" ] && { echo "already present: $CONF"; exit 0; }
cat > "$CONF" <<'NGX'
server {
    listen 80;
    listen [::]:80;
    server_name admin.buildwithkulshresth.com;

    location / {
        proxy_pass         http://127.0.0.1:3010;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto https;
        client_max_body_size 3m;
    }
}
NGX
if nginx -t 2>&1; then systemctl reload nginx && echo "nginx reloaded"; else rm -f "$CONF"; echo "nginx -t failed, removed $CONF"; exit 1; fi
