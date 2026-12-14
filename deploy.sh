#!/bin/bash
# Pull, build the editor, restart the service. Run on the server as root: /root/apps/tool-admin-blog/deploy.sh
set -e
cd /root/apps/tool-admin-blog
git pull
npm ci --omit=dev
(cd web && npm ci && npm run build)
systemctl restart tool-admin-blog
sleep 2
systemctl is-active tool-admin-blog
curl -s http://127.0.0.1:3010/health; echo
