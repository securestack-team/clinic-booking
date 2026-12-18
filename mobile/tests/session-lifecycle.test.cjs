const assert = require('node:assert/strict');
const test = require('node:test');
const { SessionLifecycle } = require('../session-lifecycle.cjs');

test('a delayed expired-session cleanup cannot delete a newer login token', async () => {
  const lifecycle = new SessionLifecycle();
  const stored = { token: 'token-A' };
  const generationA = lifecycle.snapshot();
  let releaseBlocker;
  let markBlockerStarted;
  const blockerStarted = new Promise((resolve) => {
    markBlockerStarted = resolve;
  });

  const blocker = lifecycle.enqueue(() => new Promise((resolve) => {
    releaseBlocker = resolve;
    markBlockerStarted();
  }));
  const staleCleanup = lifecycle.enqueue(async () => {
    if (lifecycle.isCurrent(generationA)) stored.token = null;
  });

  const generationB = lifecycle.begin();
  const loginB = lifecycle.enqueue(async () => {
    if (lifecycle.isCurrent(generationB)) stored.token = 'token-B';
  });

  await blockerStarted;
  releaseBlocker();
  await Promise.all([blocker, staleCleanup, loginB]);

  assert.equal(stored.token, 'token-B');
});

test('storage mutations run in order so logout precedes a new login', async () => {
  const lifecycle = new SessionLifecycle();
  const stored = { token: 'token-A' };
  let releaseDelete;
  let markDeleteStarted;
  const deleteStarted = new Promise((resolve) => {
    markDeleteStarted = resolve;
  });

  const logout = lifecycle.enqueue(() => new Promise((resolve) => {
    releaseDelete = () => {
      stored.token = null;
      resolve();
    };
    markDeleteStarted();
  }));
  const login = lifecycle.enqueue(async () => {
    stored.token = 'token-B';
  });

  await deleteStarted;
  releaseDelete();
  await Promise.all([logout, login]);

  assert.equal(stored.token, 'token-B');
});
