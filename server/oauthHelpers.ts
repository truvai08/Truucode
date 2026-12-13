import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export interface GitHubAuthUser {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface SessionEntry {
  accessToken: string;
  user: GitHubAuthUser;
  expiresAt: number;
}

export interface PendingDeviceFlowEntry {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  clientId: string;
  intervalSec: number;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __oauthPendingDeviceFlows?: Map<string, PendingDeviceFlowEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const pendingDeviceFlows = (globalStore.__oauthPendingDeviceFlows ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';
export const DEVICE_FLOW_COOKIE_NAME = 'oauth_device_flow';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'];
  if (raw && /^https?:\/\//i.test(raw.trim())) {
    return raw.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function createDeviceFlowSession(params: {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  clientId: string;
  intervalSec: number;
  expiresInSec: number;
}): string {
  const now = Date.now();
  for (const [key, entry] of pendingDeviceFlows.entries()) {
    if (entry.expiresAt <= now) pendingDeviceFlows.delete(key);
  }
  while (pendingDeviceFlows.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingDeviceFlows.keys().next().value;
    if (!oldestKey) break;
    pendingDeviceFlows.delete(oldestKey);
  }
  const flowId = crypto.randomBytes(32).toString('hex');
  pendingDeviceFlows.set(flowId, {
    deviceCode: params.deviceCode,
    userCode: params.userCode,
    verificationUri: params.verificationUri,
    clientId: params.clientId,
    intervalSec: Math.max(5, params.intervalSec),
    expiresAt: now + Math.max(60, params.expiresInSec) * 1000,
  });
  return flowId;
}

export function getDeviceFlowSession(flowId: string | undefined): PendingDeviceFlowEntry | null {
  if (!flowId) return null;
  const entry = pendingDeviceFlows.get(flowId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    pendingDeviceFlows.delete(flowId);
    return null;
  }
  return entry;
}

export function updateDeviceFlowInterval(flowId: string, intervalSec: number): void {
  const entry = pendingDeviceFlows.get(flowId);
  if (entry) {
    entry.intervalSec = Math.max(5, intervalSec);
  }
}

export function deleteDeviceFlowSession(flowId: string | undefined): void {
  if (flowId) pendingDeviceFlows.delete(flowId);
}

export function saveSession(
  sessionId: string,
  accessToken: string,
  user: GitHubAuthUser
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    accessToken,
    user,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getSession(sessionId: string | undefined): SessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'GitHub connected successfully. This window will close automatically.'
    : 'GitHub authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>GitHub OAuth Callback</title></head>
  <body>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
