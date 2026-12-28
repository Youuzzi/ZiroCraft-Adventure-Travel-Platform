export interface AuthenticatedUser {
  sessionId: string;
  userId: string;
  email: string;
  displayName: string;
  permissions: string[];
  isOwner?: boolean;
  mfaEnabled: boolean;
  mfaVerifiedAt?: string | undefined;
  mfaMethod?: string | undefined;
}

export interface AuthenticatedSession {
  token: string;
  expiresAt: Date;
  mfaRequired: boolean;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
}
