import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['electron/local/__tests__/**/*.test.ts'],
  },
})
