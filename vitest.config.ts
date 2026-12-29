import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      DATABASE_URL: 'postgresql://edilo:edilo@127.0.0.1:5432/edilo_test',
      APP_URL: 'http://127.0.0.1:5173',
    },
  },
})
