import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createDeviceFlowSession,
  createOAuthState,
  deleteDeviceFlowSession,
  deleteSession,
  getDeviceFlowSession,
  getRedirectUri,
  getSession,
  isAllowedRequestOrigin,
  saveSession,
  updateDeviceFlowInterval,
} from './oauthHelpers.ts';

test('OAuth state & nonce validation succeeds once and rejects replay or mismatch', () => {
  const { state, nonce } = createOAuthState();
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  // State was consumed on first attempt; fresh one succeeds
  const pair = createOAuthState();
  assert.equal(consumeOAuthState(pair.state, pair.nonce), true);
  assert.equal(consumeOAuthState(pair.state, pair.nonce), false);
});

test('Device Flow session create, interval update, and delete lifecycle', () => {
  const flowId = createDeviceFlowSession({
    deviceCode: 'dc-secret-123',
    userCode: 'ABCD-1234',
    verificationUri: 'https://github.com/login/device',
    clientId: 'client-123',
    intervalSec: 5,
    expiresInSec: 600,
  });
  const entry = getDeviceFlowSession(flowId);
  assert.ok(entry);
  assert.equal(entry.userCode, 'ABCD-1234');
  assert.equal(entry.intervalSec, 5);

  updateDeviceFlowInterval(flowId, 10);
  assert.equal(getDeviceFlowSession(flowId)?.intervalSec, 10);

  deleteDeviceFlowSession(flowId);
  assert.equal(getDeviceFlowSession(flowId), null);
});

test('Session save, retrieve, and delete lifecycle', () => {
  const user = {
    login: 'octocat',
    name: 'The Octocat',
    avatarUrl: 'https://avatars.githubusercontent.com/u/583231',
    htmlUrl: 'https://github.com/octocat',
  };
  saveSession('sess-123', 'gho_secret', user);
  const found = getSession('sess-123');
  assert.ok(found);
  assert.equal(found.user.login, 'octocat');
  assert.equal(found.accessToken, 'gho_secret');

  deleteSession('sess-123');
  assert.equal(getSession('sess-123'), null);
});

test('Redirect URI and Origin validation follow APP_URL', () => {
  const prev = process.env['APP_URL'];
  try {
    process.env['APP_URL'] = 'https://example-trucode.run.app/';
    assert.equal(getRedirectUri('/auth/callback'), 'https://example-trucode.run.app/auth/callback');
    assert.equal(isAllowedRequestOrigin('https://example-trucode.run.app'), true);
    assert.equal(isAllowedRequestOrigin('https://evil.example.com'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    if (prev === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prev;
  }
});
