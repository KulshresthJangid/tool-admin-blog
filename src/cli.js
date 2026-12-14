import { randomBytes } from 'node:crypto'
import { hashPassword } from './auth.js'

const [cmd, arg] = process.argv.slice(2)
if (cmd === 'set-password') {
  const pw = arg || randomBytes(12).toString('base64url')
  console.log('ADMIN_PASSWORD_HASH=' + hashPassword(pw))
  if (!arg) console.error('Generated password (shown once, not stored): ' + pw)
} else if (cmd === 'secret') {
  console.log('TOKEN_SECRET=' + randomBytes(32).toString('base64url'))
} else {
  console.error('usage: node src/cli.js set-password [password] | secret')
  process.exit(1)
}
