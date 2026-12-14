# blog-api

Blog posts live in MongoDB (`blogdb.posts`). This service exposes them:

- **Public (no auth):** `GET /v1/posts` (all published posts, full bodies), `GET /v1/posts/:slug`. CORS open.
- **Admin (single password, Bearer token):** `POST /v1/admin/login`, `GET|POST /v1/admin/posts`, `GET|PUT|DELETE /v1/admin/posts/:slug`,
  `GET /v1/admin/posts/:slug/revisions`, `GET|POST /v1/admin/rebuild`. Every overwrite/delete keeps the old version in `revisions`.

The site (tic-tac-toe) pulls posts from the public API at build time (`scripts/fetch-posts.mjs`) so the pages stay
prerendered for search engines, and the editor at `/blog-admin` on the site talks to the admin API.

## Run

```
npm install
node src/cli.js set-password        # prints ADMIN_PASSWORD_HASH (+ a generated password, shown once)
node src/cli.js secret              # prints TOKEN_SECRET
MONGO_URL=... ADMIN_PASSWORD_HASH=... TOKEN_SECRET=... REBUILD_CMD="/root/apps/tic-tac-toe/deploy.sh" npm start
```

Env: `MONGO_URL`, `MONGO_DB` (default `blogdb`), `ADMIN_PASSWORD_HASH`, `TOKEN_SECRET`, `PORT` (3010), `REBUILD_CMD`,
`REBUILD_LOG`, `ADMIN_ORIGINS`. Tests need a Mongo: `docker run -d --rm -p 27018:27017 mongo:7 && npm test`.

Load posts from JSON: `MONGO_URL=... node scripts/migrate.mjs ../tic-tac-toe/src/data/posts.snapshot.json`.
Server deploy files: `deploy/blog-api.service`, `deploy/nginx-blog-api.sh`.
