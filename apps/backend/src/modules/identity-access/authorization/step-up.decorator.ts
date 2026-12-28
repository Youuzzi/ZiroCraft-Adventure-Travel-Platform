import { SetMetadata } from '@nestjs/common';

export const STEP_UP_MAX_AGE_SECONDS = 'step_up_max_age_seconds';

export const RequireStepUp = (maxAgeSeconds = 300) =>
  SetMetadata(STEP_UP_MAX_AGE_SECONDS, maxAgeSeconds);
