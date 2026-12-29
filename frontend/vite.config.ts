import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    proxy: Object.fromEntries(
      ['/api', '/oauth2', '/login', '/logout', '/actuator/health'].map((k) => [
        k,
        'http://127.0.0.1:8080',
      ])
    ),
  },
  test: { include: ['src/**/*.test.ts'] },
})
