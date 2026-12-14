// Runs the site's deploy script when the editor asks for a rebuild. One at a time; output kept in a log file.
import { spawn } from 'node:child_process'
import { createWriteStream, readFileSync, existsSync } from 'node:fs'

export function makeRebuilder({ cmd, logFile }) {
  const state = { running: false, startedAt: null, finishedAt: null, exitCode: null }
  return {
    state: () => ({ ...state, enabled: !!cmd }),
    start() {
      if (!cmd) return { ok: false, reason: 'REBUILD_CMD is not set on this server' }
      if (state.running) return { ok: false, reason: 'a rebuild is already running' }
      const out = createWriteStream(logFile, { flags: 'w' })
      const child = spawn('bash', ['-c', cmd], { stdio: ['ignore', 'pipe', 'pipe'], detached: false })
      child.stdout.pipe(out, { end: false }); child.stderr.pipe(out, { end: false })
      Object.assign(state, { running: true, startedAt: new Date().toISOString(), finishedAt: null, exitCode: null })
      child.on('close', (code) => {
        Object.assign(state, { running: false, finishedAt: new Date().toISOString(), exitCode: code })
        out.end()
      })
      child.on('error', (e) => { out.write(String(e)); Object.assign(state, { running: false, exitCode: -1 }); out.end() })
      return { ok: true }
    },
    tail(lines = 40) {
      if (!existsSync(logFile)) return ''
      return readFileSync(logFile, 'utf8').split('\n').slice(-lines).join('\n')
    },
  }
}
