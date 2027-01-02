import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['testing/**/*.spec.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});

if (process.env.NUN_REQUIRE_POSTGRES_TESTS === 'true' && !process.env.DATABASE_URL) {
  throw new Error('PostgreSQL tests were required, but DATABASE_URL was not provided.');
}
