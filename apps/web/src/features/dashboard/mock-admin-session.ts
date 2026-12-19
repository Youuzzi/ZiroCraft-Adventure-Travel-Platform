const storageKey = 'nun-adventure:mock-admin-session:v1';

export type MockAdminSession = {
  name: string;
  email: string;
  mode: 'LOCAL_PREVIEW';
};

const previewSession: MockAdminSession = {
  name: 'Admin NUN',
  email: 'admin@nunadventure.local',
  mode: 'LOCAL_PREVIEW',
};

export function getMockAdminSession(): MockAdminSession | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawSession = window.localStorage.getItem(storageKey);
    if (!rawSession) return null;

    const parsed: unknown = JSON.parse(rawSession);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('mode' in parsed) ||
      parsed.mode !== 'LOCAL_PREVIEW'
    ) {
      return null;
    }

    return previewSession;
  } catch {
    return null;
  }
}

export function startMockAdminSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(storageKey, JSON.stringify(previewSession));
}

export function endMockAdminSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(storageKey);
}
