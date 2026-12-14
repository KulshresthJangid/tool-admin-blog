#!/bin/bash
# Rebuild the blog from blogDB. This is what the editor's "Publish" button runs (takes about a second).
# Needs BLOG_CONTACT_EMAIL in the environment (/etc/blog-api.env).
set -e
cd "$(dirname "$0")/.."
OUT=${BLOG_OUT:-/var/www/blog-site}
node blog-site/build.mjs --api "${BLOG_API_URL:-http://127.0.0.1:3010}" --out "$OUT"
command -v restorecon >/dev/null && restorecon -R "$OUT" || true
