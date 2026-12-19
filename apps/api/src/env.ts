import { config } from 'dotenv';
import { resolve } from 'node:path';

// Resolve from this file so API startup works from apps/api and from compiled dist.
config({ path: resolve(import.meta.dirname, '../../../.env') });
