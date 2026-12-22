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

## Reader reactions and notes

Each post page has a "Was this useful?" row (👍 Useful, 🔥 Great, 💡 Learned something). A reaction counts at once; the reader may then add a
name and a note, which stay hidden until approved in the editor's **Feedback** panel (Approve / Reject / Delete).
- Public: `GET|POST /v1/posts/:slug/feedback` (CORS limited to `PUBLIC_ORIGINS`, default the blog). Admin: `GET /v1/admin/feedback?status=pending|approved`, `PUT|DELETE /v1/admin/feedback/:id`.
- Spam control: honeypot field, minimum fill time, 20 writes per 10 min per IP, no links in names or notes, moderation before anything is shown.
- Privacy: no email is collected; the visitor key is an HMAC of IP + user agent (needs `TOKEN_SECRET`), the raw IP is never stored.
- Env: `PUBLIC_ORIGINS`, `TRUST_CF_IP=1` (only if all traffic really comes through Cloudflare, so the real IP is used), and for the blog build `BLOG_ENGAGE_API` (default `https://admin.buildwithkulshresth.com`).
- After deploying, press **Publish to site** once so existing posts get the new section.

Load posts from JSON: `MONGO_URL=... node scripts/migrate.mjs ../tic-tac-toe/src/data/posts.snapshot.json`.

## Deploy (homelab, as root)

First time: `git clone git@github.com:KulshresthJangid/tool-admin-blog.git /root/apps/tool-admin-blog`, put the env in
`/etc/blog-api.env` (SELinux needs it outside /root), `cp deploy/tool-admin-blog.service /etc/systemd/system/`,
`systemctl enable tool-admin-blog`, `bash deploy/nginx-admin-blog.sh`, then `./deploy.sh`. After that every update is
`/root/apps/tool-admin-blog/deploy.sh`. DNS: `*.buildwithkulshresth.com` already points at nginx.

## The public blog (blog.buildwithkulshresth.com)

`blog-site/` renders the blog as static HTML straight from the posts API: its own landing page, one page per post
(`/<slug>`), `sitemap.xml`, `feed.xml`, `robots.txt`, JSON-LD and canonical tags. `blog-site/build.sh` builds into
`/var/www/blog-site` and swaps it in only if the verification passes (one h1, canonical, valid JSON-LD, no broken links,
sitemap matches), so a bad post can never take the live blog down. This is what the editor's **Publish to site** button runs
(about a second). It needs `BLOG_CONTACT_EMAIL` in the environment (`/etc/blog-api.env`); the address is never stored in the code.

The portfolio (buildwithkulshresth.com) links to the blog and 301-redirects the old `/blog/<slug>` URLs here
(`tic-tac-toe/deploy/nginx-blog-moved.sh`). Its footer and project pages list posts as of its last build.
Server setup for the blog host: `bash deploy/nginx-blog-site.sh`, set `REBUILD_CMD=/root/apps/tool-admin-blog/blog-site/build.sh`.
