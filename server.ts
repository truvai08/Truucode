import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  GitHubAuthStatus,
  GitHubFolderLayout,
  ParsedTestCase,
  SubmissionRecord,
  UserProgress,
} from './src/shared/types.ts';
import { filterAndSortProblems } from './src/utils/problemParser.ts';
import {
  validateBranchName,
  validateOwnerLogin,
  validateRepoName,
} from './src/utils/githubFormat.ts';
import {
  getAllProblems,
  getProblemDetail,
  getStoreMetadata,
  initProblemStore,
} from './server/problemLoader.ts';
import {
  attachGithubUrlToSubmission,
  readUserProgress,
  recordSubmissionInStore,
  updateGithubConfigInStore,
  writeUserProgress,
} from './server/progressStore.ts';
import { executeProblemCode } from './server/runner.ts';
import {
  consumeOAuthState,
  createDeviceFlowSession,
  createOAuthState,
  deleteDeviceFlowSession,
  deleteSession,
  DEVICE_FLOW_COOKIE_NAME,
  getDeviceFlowSession,
  getRedirectUri,
  getSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSession,
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  updateDeviceFlowInterval,
} from './server/oauthHelpers.ts';
import {
  createGitHubRepo,
  fetchGitHubUser,
  listGitHubRepos,
  pushProblemSolutionToGitHub,
} from './server/githubSync.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

function getGitHubClientId(): string | null {
  let clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
  if (!clientId && fs.existsSync(path.resolve(process.cwd(), '.env'))) {
    dotenv.config({ override: false });
    clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
  }
  return clientId || null;
}

function getGitHubOAuthCreds(): { clientId: string; clientSecret: string } | null {
  let clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
  let clientSecret = (process.env['GITHUB_CLIENT_SECRET'] || '').trim();
  if ((!clientId || !clientSecret) && fs.existsSync(path.resolve(process.cwd(), '.env'))) {
    dotenv.config({ override: false });
    clientId = (process.env['GITHUB_CLIENT_ID'] || '').trim();
    clientSecret = (process.env['GITHUB_CLIENT_SECRET'] || '').trim();
  }
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

async function startServer() {
  initProblemStore();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // --- GitHub OAuth 2.0 & Device Flow Endpoints ---
  app.get('/api/auth/status', (req, res) => {
    const clientId = getGitHubClientId();
    const creds = getGitHubOAuthCreds();
    const session = getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    const status: GitHubAuthStatus = {
      configured: Boolean(clientId),
      popupOAuthConfigured: Boolean(creds),
      connected: Boolean(session),
      user: session?.user ?? null,
      expectedCallbackUrl: getRedirectUri('/auth/callback'),
    };
    res.json(status);
  });

  app.post('/api/auth/device/start', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }

    const clientId = getGitHubClientId();
    if (!clientId) {
      res.status(400).json({
        error: 'GITHUB_CLIENT_ID is not configured in AI Studio Secrets.',
        configured: false,
      });
      return;
    }

    try {
      const params = new URLSearchParams({
        client_id: clientId,
        scope: 'repo read:user',
      });
      const ghRes = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const data = (await ghRes.json().catch(() => ({}))) as {
        device_code?: string;
        user_code?: string;
        verification_uri?: string;
        expires_in?: number;
        interval?: number;
        error?: string;
        error_description?: string;
      };

      if (!ghRes.ok || !data.device_code || !data.user_code || !data.verification_uri) {
        res.status(400).json({
          error:
            data.error_description ||
            data.error ||
            'Failed to start GitHub Device Flow authorization.',
        });
        return;
      }

      const intervalSec = Math.max(5, Number(data.interval) || 5);
      const expiresInSec = Math.max(60, Number(data.expires_in) || 900);
      const flowId = createDeviceFlowSession({
        deviceCode: data.device_code,
        userCode: data.user_code,
        verificationUri: data.verification_uri,
        clientId,
        intervalSec,
        expiresInSec,
      });

      res.cookie(DEVICE_FLOW_COOKIE_NAME, flowId, {
        path: '/api/auth/device',
        maxAge: expiresInSec * 1000,
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });

      res.json({
        userCode: data.user_code,
        verificationUri: data.verification_uri,
        expiresIn: expiresInSec,
        interval: intervalSec,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to reach GitHub Device Flow API',
      });
    }
  });

  app.post('/api/auth/device/poll', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }

    const flowId =
      typeof req.cookies?.[DEVICE_FLOW_COOKIE_NAME] === 'string'
        ? req.cookies[DEVICE_FLOW_COOKIE_NAME]
        : undefined;
    const flow = getDeviceFlowSession(flowId);
    if (!flow || !flowId) {
      res.clearCookie(DEVICE_FLOW_COOKIE_NAME, {
        path: '/api/auth/device',
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      res.status(200).json({
        status: 'expired',
        error: 'Device authorization session expired. Please click Connect GitHub again.',
      });
      return;
    }

    try {
      const params = new URLSearchParams({
        client_id: flow.clientId,
        device_code: flow.deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      });
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
        error_description?: string;
        interval?: number;
      };

      if (tokenData.access_token) {
        deleteDeviceFlowSession(flowId);
        res.clearCookie(DEVICE_FLOW_COOKIE_NAME, {
          path: '/api/auth/device',
          httpOnly: true,
          secure: true,
          sameSite: 'none',
        });

        const ghUser = await fetchGitHubUser(tokenData.access_token);
        const sessionId = crypto.randomBytes(32).toString('hex');
        saveSession(sessionId, tokenData.access_token, ghUser);

        const currentProgress = readUserProgress();
        if (!currentProgress.githubConfig?.owner) {
          updateGithubConfigInStore({ owner: ghUser.login });
        }

        res.cookie(SESSION_COOKIE_NAME, sessionId, {
          path: '/',
          maxAge: 7 * 24 * 60 * 60 * 1000,
          httpOnly: true,
          secure: true,
          sameSite: 'none',
        });

        res.json({ status: 'connected', user: ghUser });
        return;
      }

      if (tokenData.error === 'authorization_pending') {
        res.json({ status: 'pending', interval: flow.intervalSec });
        return;
      }

      if (tokenData.error === 'slow_down') {
        const nextInterval = Math.max(flow.intervalSec + 5, Number(tokenData.interval) || 10);
        updateDeviceFlowInterval(flowId, nextInterval);
        res.json({ status: 'pending', interval: nextInterval });
        return;
      }

      deleteDeviceFlowSession(flowId);
      res.clearCookie(DEVICE_FLOW_COOKIE_NAME, {
        path: '/api/auth/device',
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      res.json({
        status: tokenData.error === 'expired_token' ? 'expired' : 'error',
        error:
          tokenData.error_description ||
          tokenData.error ||
          'GitHub authorization could not be completed.',
      });
    } catch (err) {
      res.status(500).json({
        status: 'error',
        error: err instanceof Error ? err.message : 'Network error polling GitHub',
      });
    }
  });

  app.post('/api/auth/device/cancel', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const flowId =
      typeof req.cookies?.[DEVICE_FLOW_COOKIE_NAME] === 'string'
        ? req.cookies[DEVICE_FLOW_COOKIE_NAME]
        : undefined;
    deleteDeviceFlowSession(flowId);
    res.clearCookie(DEVICE_FLOW_COOKIE_NAME, {
      path: '/api/auth/device',
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    res.json({ ok: true });
  });

  app.get('/api/auth/url', (_req, res) => {
    const creds = getGitHubOAuthCreds();
    if (!creds) {
      res.status(400).json({
        error: 'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are not configured in AI Studio Secrets.',
        configured: false,
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      path: '/auth/callback',
      maxAge: 10 * 60 * 1000,
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });

    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', creds.clientId);
    authUrl.searchParams.set('redirect_uri', getRedirectUri('/auth/callback'));
    authUrl.searchParams.set('scope', 'repo read:user');
    authUrl.searchParams.set('state', state);

    res.json({ url: authUrl.toString() });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    try {
      const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
      const errorDesc =
        typeof req.query.error_description === 'string' ? req.query.error_description : '';
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const nonceCookie =
        typeof req.cookies?.[STATE_COOKIE_NAME] === 'string'
          ? req.cookies[STATE_COOKIE_NAME]
          : undefined;

      res.clearCookie(STATE_COOKIE_NAME, {
        path: '/auth/callback',
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });

      if (errorParam) {
        res.status(400).send(renderOAuthCallbackHtml(false, errorDesc || errorParam));
        return;
      }

      if (!consumeOAuthState(state, nonceCookie)) {
        res.status(400).send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state.'));
        return;
      }

      const creds = getGitHubOAuthCreds();
      if (!creds || !code) {
        res.status(400).send(renderOAuthCallbackHtml(false, 'Missing OAuth credentials or code.'));
        return;
      }

      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenData.access_token) {
        res
          .status(400)
          .send(
            renderOAuthCallbackHtml(
              false,
              tokenData.error_description || tokenData.error || 'Token exchange failed.'
            )
          );
        return;
      }

      const ghUser = await fetchGitHubUser(tokenData.access_token);
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSession(sessionId, tokenData.access_token, ghUser);

      // Default repository owner to connected user if unset
      const currentProgress = readUserProgress();
      if (!currentProgress.githubConfig?.owner) {
        updateGithubConfigInStore({ owner: ghUser.login });
      }

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });

      res.status(200).send(renderOAuthCallbackHtml(true));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected OAuth error';
      res.status(400).send(renderOAuthCallbackHtml(false, msg));
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    deleteSession(req.cookies?.[SESSION_COOKIE_NAME]);
    res.clearCookie(SESSION_COOKIE_NAME, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    res.json({ ok: true });
  });

  // --- GitHub Connector Endpoints ---
  app.get('/api/github/repos', async (req, res) => {
    const session = getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    if (!session) {
      res.status(401).json({ error: 'Not connected to GitHub' });
      return;
    }
    try {
      const repos = await listGitHubRepos(session.accessToken);
      res.json({ repos });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to list GitHub repositories',
      });
    }
  });

  app.post('/api/github/repos', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const session = getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    if (!session) {
      res.status(401).json({ error: 'Not connected to GitHub' });
      return;
    }

    const { name, isPrivate } = req.body as { name?: string; isPrivate?: boolean };
    const cleanName = (name || '').trim();
    if (!validateRepoName(cleanName)) {
      res.status(400).json({ error: 'Invalid repository name' });
      return;
    }

    try {
      const repo = await createGitHubRepo(session.accessToken, cleanName, Boolean(isPrivate));
      const progress = updateGithubConfigInStore({
        owner: repo.ownerLogin,
        repo: repo.name,
        branch: repo.defaultBranch || 'main',
        lastError: '',
      });
      res.json({ repo, progress });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create repository',
      });
    }
  });

  app.put('/api/github/config', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }

    const body = req.body as {
      owner?: string;
      repo?: string;
      branch?: string;
      layout?: GitHubFolderLayout;
      autoPush?: boolean;
      includeReadme?: boolean;
    };

    const owner = typeof body.owner === 'string' ? body.owner.trim() : '';
    const repo = typeof body.repo === 'string' ? body.repo.trim() : '';
    const branch = typeof body.branch === 'string' ? body.branch.trim() || 'main' : 'main';

    if (owner && !validateOwnerLogin(owner)) {
      res.status(400).json({ error: 'Invalid GitHub owner username' });
      return;
    }
    if (repo && !validateRepoName(repo)) {
      res.status(400).json({ error: 'Invalid repository name' });
      return;
    }
    if (!validateBranchName(branch)) {
      res.status(400).json({ error: 'Invalid branch name' });
      return;
    }

    const layout: GitHubFolderLayout =
      body.layout === 'difficulty-folder' || body.layout === 'flat'
        ? body.layout
        : 'problem-folder';

    const progress = updateGithubConfigInStore({
      owner,
      repo,
      branch,
      layout,
      autoPush: typeof body.autoPush === 'boolean' ? body.autoPush : true,
      includeReadme: typeof body.includeReadme === 'boolean' ? body.includeReadme : true,
    });
    res.json({ progress });
  });

  app.post('/api/github/push', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const session = getSession(req.cookies?.[SESSION_COOKIE_NAME]);
    if (!session) {
      res.status(401).json({ error: 'Connect your GitHub account first' });
      return;
    }

    const { slug, code, langSlug, runtimeMs, memoryMb, submissionId } = req.body as {
      slug?: string;
      code?: string;
      langSlug?: string;
      runtimeMs?: number;
      memoryMb?: number;
      submissionId?: string;
    };

    if (!slug || typeof code !== 'string' || !langSlug) {
      res.status(400).json({ error: 'slug, code, and langSlug are required' });
      return;
    }

    const currentProgress = readUserProgress();
    const cfg = currentProgress.githubConfig;
    const owner = cfg?.owner || session.user.login;
    const repo = cfg?.repo || '';
    if (!repo) {
      res.status(400).json({ error: 'Select or create a GitHub repository in GitHub Connector first' });
      return;
    }

    const problem = await getProblemDetail(slug);
    if (!problem) {
      res.status(404).json({ error: 'Problem not found' });
      return;
    }

    try {
      const pushed = await pushProblemSolutionToGitHub({
        token: session.accessToken,
        owner,
        repo,
        branch: cfg?.branch || 'main',
        layout: cfg?.layout || 'problem-folder',
        includeReadme: cfg?.includeReadme ?? true,
        problem,
        code,
        langSlug,
        runtimeMs: typeof runtimeMs === 'number' ? runtimeMs : 0,
        memoryMb: typeof memoryMb === 'number' ? memoryMb : 0,
      });

      let progress = updateGithubConfigInStore({
        owner,
        lastPushAt: new Date().toISOString(),
        lastPushUrl: pushed.codeUrl,
        lastError: '',
      });
      if (submissionId) {
        progress = attachGithubUrlToSubmission(submissionId, pushed.codeUrl, pushed.codePath);
      }
      res.json({
        push: { pushed: true, ...pushed },
        progress,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub push failed';
      const progress = updateGithubConfigInStore({ lastError: msg });
      res.status(400).json({ error: msg, progress });
    }
  });

  // List & filter all 4,138 problems
  app.get('/api/problems', (req, res) => {
    const all = getAllProblems();
    const meta = getStoreMetadata();
    const progress = readUserProgress();

    const solvedSet = new Set(progress.solvedSlugs);
    const attemptedSet = new Set(progress.attemptedSlugs);

    const listId = typeof req.query.listId === 'string' ? req.query.listId : '';
    let customListSlugs: Set<string> | undefined;
    if (listId === 'favorites') {
      customListSlugs = new Set(progress.favoriteSlugs);
    } else if (listId) {
      const found = progress.customLists.find((l) => l.id === listId);
      if (found) customListSlugs = new Set(found.slugs);
    }

    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'id';
    const sortBy = (['id', 'acRate', 'difficulty', 'likes', 'frequency'].includes(sortByRaw)
      ? sortByRaw
      : 'id') as 'id' | 'acRate' | 'difficulty' | 'likes' | 'frequency';

    const sortDir = req.query.sortDir === 'desc' ? 'desc' : 'asc';
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 50));

    const filtered = filterAndSortProblems(
      all,
      {
        search: typeof req.query.search === 'string' ? req.query.search : '',
        category: typeof req.query.category === 'string' ? req.query.category : 'All Topics',
        difficulty: typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All',
        status: typeof req.query.status === 'string' ? req.query.status : 'All',
        tag: typeof req.query.tag === 'string' ? req.query.tag : '',
        studyPlan: typeof req.query.studyPlan === 'string' ? req.query.studyPlan : '',
        company: typeof req.query.company === 'string' ? req.query.company : '',
        sortBy,
        sortDir,
      },
      solvedSet,
      attemptedSet,
      customListSlugs
    );

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    res.json({
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
      categoryCounts: meta.categoryCounts,
      topicCounts: meta.topicCounts,
      companyCounts: meta.companyCounts,
      studyPlans: meta.studyPlans,
    });
  });

  // Deterministic daily challenge for a given YYYY-MM-DD date
  app.get('/api/problems/daily', (req, res) => {
    const all = getAllProblems();
    const dateStr =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);

    const pool = all.filter((p) => p.category === 'Algorithms' && p.likes > 100);
    const seed = dateStr.split('-').reduce((acc, part) => acc * 31 + Number(part), 7);
    const picked = pool[Math.abs(seed) % pool.length] || all[0];
    res.json({ date: dateStr, problem: picked });
  });

  // Pick random problem matching optional filters
  app.get('/api/problems/random', (req, res) => {
    const all = getAllProblems();
    const progress = readUserProgress();
    const solvedSet = new Set(progress.solvedSlugs);
    const attemptedSet = new Set(progress.attemptedSlugs);

    const filtered = filterAndSortProblems(
      all,
      {
        search: typeof req.query.search === 'string' ? req.query.search : '',
        category: typeof req.query.category === 'string' ? req.query.category : 'All Topics',
        difficulty: typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All',
        status: typeof req.query.status === 'string' ? req.query.status : 'All',
        tag: typeof req.query.tag === 'string' ? req.query.tag : '',
        studyPlan: typeof req.query.studyPlan === 'string' ? req.query.studyPlan : '',
        company: typeof req.query.company === 'string' ? req.query.company : '',
      },
      solvedSet,
      attemptedSet
    );

    const pool = filtered.length > 0 ? filtered : all;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    res.json({ problem: picked });
  });

  // Full problem detail (unlocked for all 4,138)
  app.get('/api/problems/:slug', async (req, res) => {
    const detail = await getProblemDetail(req.params.slug);
    if (!detail) {
      res.status(404).json({ error: 'Problem not found' });
      return;
    }
    res.json(detail);
  });

  // Real code execution + automatic GitHub push on Accepted submit
  app.post('/api/execute', async (req, res) => {
    try {
      const { slug, code, langSlug, mode, customTestCases } = req.body as {
        slug?: string;
        code?: string;
        langSlug?: string;
        mode?: 'run' | 'submit';
        customTestCases?: ParsedTestCase[];
      };

      if (!slug || typeof code !== 'string' || !langSlug) {
        res.status(400).json({ error: 'slug, code, and langSlug are required' });
        return;
      }

      const problem = await getProblemDetail(slug);
      if (!problem) {
        res.status(404).json({ error: 'Problem not found' });
        return;
      }

      const execResult = await executeProblemCode({
        problem,
        code,
        langSlug,
        customTestCases,
      });

      let updatedProgress: UserProgress | undefined;
      if (mode === 'submit') {
        const finalStatus =
          execResult.status === 'Evaluated' ? 'Accepted' : execResult.status;
        const record: SubmissionRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          problemId: problem.id,
          slug: problem.slug,
          title: problem.title,
          language: langSlug,
          status: finalStatus,
          runtimeMs: execResult.runtimeMs,
          memoryMb: execResult.memoryMb,
          passedCount: execResult.passedCount,
          totalCount: execResult.totalCount,
          code,
          timestamp: new Date().toISOString(),
        };
        const today = new Date().toISOString().slice(0, 10);
        updatedProgress = recordSubmissionInStore(record, today);

        // Auto-push to GitHub if connected & configured with autoPush
        if (finalStatus === 'Accepted') {
          const session = getSession(req.cookies?.[SESSION_COOKIE_NAME]);
          const ghCfg = updatedProgress.githubConfig;
          const targetOwner = ghCfg?.owner || session?.user.login || '';
          const targetRepo = ghCfg?.repo || '';

          if (session && ghCfg?.autoPush && targetOwner && targetRepo) {
            try {
              const pushed = await pushProblemSolutionToGitHub({
                token: session.accessToken,
                owner: targetOwner,
                repo: targetRepo,
                branch: ghCfg.branch || 'main',
                layout: ghCfg.layout || 'problem-folder',
                includeReadme: ghCfg.includeReadme ?? true,
                problem,
                code,
                langSlug,
                runtimeMs: execResult.runtimeMs,
                memoryMb: execResult.memoryMb,
              });
              execResult.githubPush = { pushed: true, ...pushed };
              updatedProgress = updateGithubConfigInStore({
                owner: targetOwner,
                lastPushAt: new Date().toISOString(),
                lastPushUrl: pushed.codeUrl,
                lastError: '',
              });
              updatedProgress = attachGithubUrlToSubmission(
                record.id,
                pushed.codeUrl,
                pushed.codePath
              );
            } catch (ghErr) {
              const errMsg = ghErr instanceof Error ? ghErr.message : 'GitHub auto-push failed';
              execResult.githubPush = { pushed: false, error: errMsg };
              updatedProgress = updateGithubConfigInStore({ lastError: errMsg });
            }
          }
        }
      }

      res.json({ execution: execResult, progress: updatedProgress });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Execution error',
      });
    }
  });

  // Progress & persistence endpoints
  app.get('/api/progress', (_req, res) => {
    res.json(readUserProgress());
  });

  app.put('/api/progress', (req, res) => {
    const body = req.body as Partial<UserProgress>;
    const current = readUserProgress();
    const merged: UserProgress = {
      ...current,
      ...body,
    };
    res.json(writeUserProgress(merged));
  });

  // Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
