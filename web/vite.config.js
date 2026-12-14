import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In dev the editor talks to the API on :3010 through this proxy, so there is no CORS and the code is the same as in production.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/v1': 'http://127.0.0.1:3010', '/health': 'http://127.0.0.1:3010' } },
})
