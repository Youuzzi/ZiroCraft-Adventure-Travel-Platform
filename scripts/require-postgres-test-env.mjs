import { existsSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const workingDirectory = relative(repositoryRoot, process.cwd()) || '.';
const testEnvFile = resolve(repositoryRoot, '.env.test');
const requireFromApi = createRequire(resolve(repositoryRoot, 'apps/backend/package.json'));
const { config } = requireFromApi('dotenv');
const inheritedValue = process.env.DATABASE_URL?.trim();

if (!existsSync(testEnvFile)) {
  throw new Error('PostgreSQL tests require the dedicated repository-root .env.test file.');
}

const loaded = config({ path: testEnvFile, override: true, quiet: true });
if (loaded.error) {
  throw new Error('PostgreSQL test environment could not be loaded from .env.test.');
}

const value = process.env.DATABASE_URL?.trim();
let databaseName = 'unavailable';
let targetAllowed = false;
if (value) {
  try {
    const databaseUrl = new URL(value);
    if (['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
      databaseName = decodeURIComponent(databaseUrl.pathname.slice(1)) || 'empty';
      targetAllowed = databaseName.toLowerCase().endsWith('_test');
    } else {
      databaseName = 'non-postgresql-url';
    }
  } catch {
    databaseName = 'unparseable';
  }
}
process.stderr.write(
  `[postgres-test-env] cwd=${workingDirectory} envFile=loaded inheritedDATABASE_URL=${inheritedValue ? 'present' : 'missing'} ` +
    `effectiveDATABASE_URL=${value ? 'present' : 'missing'} database=${databaseName} testSuffix=${targetAllowed}\n`,
);

if (!value) {
  throw new Error('PostgreSQL tests require DATABASE_URL from the dedicated .env.test file.');
}

if (
  databaseName === 'unparseable' ||
  databaseName === 'non-postgresql-url' ||
  databaseName === 'empty'
) {
  throw new Error('PostgreSQL test DATABASE_URL must be a valid PostgreSQL connection URL.');
}

if (!targetAllowed) {
  throw new Error(
    'PostgreSQL test DATABASE_URL must target a dedicated database whose name ends in _test.',
  );
}

process.env.NUN_REQUIRE_POSTGRES_TESTS = 'true';
