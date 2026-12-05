export interface AuthenticatedUser {
  sessionId: string;
  userId: string;
  email: string;
  displayName: string;
  permissions: string[];
}

export interface AuthenticatedSession {
  token: string;
  expiresAt: Date;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
}
