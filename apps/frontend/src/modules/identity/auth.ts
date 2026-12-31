import { apiRequest, setCsrfToken } from '@/lib/api/client';

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
};

export type AuthSession = {
  user: AuthUser;
  permissions: string[];
  isOwner: boolean;
  mfaEnabled: boolean;
  csrfToken: string;
};

type LoginResult = {
  user: AuthUser;
  expiresAt: string;
  mfaRequired: boolean;
  csrfToken: string;
};

type MfaChallengeResult = {
  status: 'ok';
  csrfToken: string;
};

type MfaEnrollment = {
  credentialId: string;
  secret: string;
  otpauthUrl: string;
};

type MfaEnrollmentResult = {
  recoveryCodes: string[];
};

export async function login(email: string, password: string): Promise<LoginResult> {
  return apiRequest<LoginResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
}

export async function verifyMfa(code: string): Promise<void> {
  await apiRequest<MfaChallengeResult>('/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function verifyStepUp(code: string): Promise<void> {
  await apiRequest<{ status: 'ok' }>('/auth/mfa/step-up', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function verifyRecoveryCode(code: string): Promise<void> {
  await apiRequest<MfaChallengeResult>('/auth/mfa/recovery', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function getCurrentSession(): Promise<AuthSession> {
  return apiRequest<AuthSession>('/auth/me');
}

export async function startMfaEnrollment(): Promise<MfaEnrollment> {
  return apiRequest<MfaEnrollment>('/auth/mfa/enroll', { method: 'POST' });
}

export async function confirmMfaEnrollment(credentialId: string, code: string): Promise<string[]> {
  const result = await apiRequest<MfaEnrollmentResult>('/auth/mfa/enroll/verify', {
    method: 'POST',
    body: JSON.stringify({ credentialId, code }),
  });
  return result.recoveryCodes;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST' });
  } finally {
    setCsrfToken(undefined);
  }
}

export async function requestPasswordReset(email: string): Promise<{ accepted: true }> {
  return apiRequest<{ accepted: true }>('/auth/password/reset/request', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim() }),
  });
}

export async function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<{ reset: true }> {
  return apiRequest<{ reset: true }>('/auth/password/reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function changeCurrentPassword(
  currentPassword: string,
  newPassword: string,
  stepUpCode?: string,
): Promise<void> {
  if (stepUpCode) await verifyStepUp(stepUpCode);
  await apiRequest<{ changed: true }>('/auth/password/change', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  setCsrfToken(undefined);
}
