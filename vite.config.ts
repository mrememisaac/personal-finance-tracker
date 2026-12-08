/// <reference types="vitest" />
/// <reference types="vite/client" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './test/setup.ts',
    // The suite is heavy (jsdom + user-event + services that simulate latency). Some
    // assertions legitimately need more than the 5s default when files run in parallel,
    // which produced phantom "Test timed out" failures for otherwise-passing tests.
    testTimeout: 15000,
    hookTimeout: 15000,
  },
  resolve: {
    alias: {
      '@': '/src'
    }
  }
})
