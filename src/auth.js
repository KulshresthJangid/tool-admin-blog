// Single-admin auth: a scrypt-hashed password in the environment and short-lived HMAC tokens. No user table.
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto'

export function hashPassword(pw) {
  const salt = randomBytes(16)
  return salt.toString('hex') + ':' + scryptSync(pw, salt, 64).toString('hex')
}

export function checkPassword(pw, stored) {
  if (!stored || typeof pw !== 'string') return false
  const [saltHex, hashHex] = stored.split(':')
  if (!saltHex || !hashHex) return false
  const want = Buffer.from(hashHex, 'hex')
  const got = scryptSync(pw, Buffer.from(saltHex, 'hex'), want.length)
  return got.length === want.length && timingSafeEqual(got, want)
}

const b64 = (b) => Buffer.from(b).toString('base64url')

export function makeToken(secret, ttlSeconds = 12 * 3600, now = Date.now()) {
  const payload = b64(JSON.stringify({ exp: Math.floor(now / 1000) + ttlSeconds }))
  return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url')
}

export function verifyToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || !secret) return false
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return false
  const want = createHmac('sha256', secret).update(payload).digest()
  const got = Buffer.from(sig, 'base64url')
  if (got.length !== want.length || !timingSafeEqual(got, want)) return false
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > now / 1000 } catch { return false }
}

/** Failed-login throttle: `max` failures per `windowMs` per key (IP). In memory, which is enough for one process. */
export function makeThrottle(max = 5, windowMs = 15 * 60 * 1000) {
  const fails = new Map()
  const recent = (k, now) => (fails.get(k) || []).filter((t) => now - t < windowMs)
  return {
    blocked: (k, now = Date.now()) => recent(k, now).length >= max,
    fail: (k, now = Date.now()) => fails.set(k, [...recent(k, now), now]),
    clear: (k) => fails.delete(k),
  }
}
