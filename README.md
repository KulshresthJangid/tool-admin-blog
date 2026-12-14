# blog-api

Blog posts live in MongoDB (`blogdb.posts`). This service exposes them:

- **Public (no auth):** `GET /v1/posts` (all published posts, full bodies), `GET /v1/posts/:slug`. CORS open.
- **Admin (single password, Bearer token):** `POST /v1/admin/login`, `GET|POST /v1/admin/posts`, `GET|PUT|DELETE /v1/admin/posts/:slug`,
  `GET /v1/admin/posts/:slug/revisions`, `GET|POST /v1/admin/rebuild`. Every overwrite/delete keeps the old version in `revisions`.

The site (tic-tac-toe) pulls posts from the public API at build time (`scripts/fetch-posts.mjs`) so the pages stay
prerendered for search engines. The editor (`web/`, React + Vite + Tailwind) is built to `web/dist` and served by this same
server, so https://admin.buildwithkulshresth.com is both the editor and the API (same origin, no CORS).

## Run locally

```
npm install && (cd web && npm install && npm run build)
node src/cli.js set-password        # prints ADMIN_PASSWORD_HASH (+ a generated password, shown once)
node src/cli.js secret              # prints TOKEN_SECRET
MONGO_URL=... ADMIN_PASSWORD_HASH=... TOKEN_SECRET=... REBUILD_CMD="/root/apps/tic-tac-toe/deploy.sh" npm start
```

Editor dev with hot reload: run the server above, then `cd web && npm run dev` (proxies `/v1` to :3010).
Env: `MONGO_URL`, `MONGO_DB` (default `blogdb`), `ADMIN_PASSWORD_HASH`, `TOKEN_SECRET`, `PORT` (3010), `REBUILD_CMD`,
`REBUILD_LOG`, `WEB_DIR`, `ADMIN_ORIGINS`. Tests need a Mongo: `docker run -d --rm -p 27018:27017 mongo:7 && npm test`.

Load posts from JSON: `MONGO_URL=... node scripts/migrate.mjs ../tic-tac-toe/src/data/posts.snapshot.json`.

## Deploy (homelab, as root)

First time: `git clone git@github.com:KulshresthJangid/tool-admin-blog.git /root/apps/tool-admin-blog`, put the env in
`/etc/blog-api.env` (SELinux needs it outside /root), `cp deploy/tool-admin-blog.service /etc/systemd/system/`,
`systemctl enable tool-admin-blog`, `bash deploy/nginx-admin-blog.sh`, then `./deploy.sh`. After that every update is
`/root/apps/tool-admin-blog/deploy.sh`. DNS: `*.buildwithkulshresth.com` already points at nginx.
