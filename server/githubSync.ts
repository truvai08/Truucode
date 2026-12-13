import {
  buildCommitMessage,
  buildGitHubFilePaths,
  buildProblemReadmeMarkdown,
  type GitHubFolderLayout,
  validateBranchName,
  validateOwnerLogin,
  validateRepoName,
} from '../src/utils/githubFormat.ts';
import type { GitHubAuthUser } from './oauthHelpers.ts';

const GITHUB_API = 'https://api.github.com';

function githubHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'TruuCode-GitHub-Connector',
  };
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  ownerLogin: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
}

export async function fetchGitHubUser(token: string): Promise<GitHubAuthUser> {
  const res = await fetch(`${GITHUB_API}/user`, {
    headers: githubHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`GitHub user fetch failed (${res.status})`);
  }
  const data = (await res.json()) as {
    login: string;
    name: string | null;
    avatar_url: string;
    html_url: string;
  };
  return {
    login: data.login,
    name: data.name,
    avatarUrl: data.avatar_url,
    htmlUrl: data.html_url,
  };
}

export async function listGitHubRepos(token: string): Promise<GitHubRepoSummary[]> {
  const res = await fetch(
    `${GITHUB_API}/user/repos?sort=updated&per_page=50&affiliation=owner`,
    { headers: githubHeaders(token) }
  );
  if (!res.ok) {
    throw new Error(`Failed to list repositories (${res.status})`);
  }
  const data = (await res.json()) as Array<{
    id: number;
    name: string;
    full_name: string;
    owner: { login: string };
    private: boolean;
    default_branch: string;
    html_url: string;
  }>;
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    ownerLogin: r.owner.login,
    private: r.private,
    defaultBranch: r.default_branch || 'main',
    htmlUrl: r.html_url,
  }));
}

export async function createGitHubRepo(
  token: string,
  name: string,
  isPrivate: boolean
): Promise<GitHubRepoSummary> {
  if (!validateRepoName(name)) {
    throw new Error('Invalid repository name. Use letters, numbers, dots, dashes, or underscores.');
  }
  const res = await fetch(`${GITHUB_API}/user/repos`, {
    method: 'POST',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      private: isPrivate,
      auto_init: true,
      description: 'Solved coding interview problems automatically synced from TruuCode',
    }),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(errBody.message || `Failed to create repository (${res.status})`);
  }

  const r = (await res.json()) as {
    id: number;
    name: string;
    full_name: string;
    owner: { login: string };
    private: boolean;
    default_branch: string;
    html_url: string;
  };
  return {
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    ownerLogin: r.owner.login,
    private: r.private,
    defaultBranch: r.default_branch || 'main',
    htmlUrl: r.html_url,
  };
}

async function getExistingFileSha(
  token: string,
  owner: string,
  repo: string,
  filePath: string,
  branch: string
): Promise<string | undefined> {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
    { headers: githubHeaders(token) }
  );
  if (!res.ok) return undefined;
  const data = (await res.json()) as { sha?: string };
  return data.sha;
}

async function upsertGitHubFile(params: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  contentUtf8: string;
  message: string;
}): Promise<{ htmlUrl: string; commitUrl: string }> {
  const { token, owner, repo, branch, filePath, contentUtf8, message } = params;
  const sha = await getExistingFileSha(token, owner, repo, filePath, branch);
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');

  const res = await fetch(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
    {
      method: 'PUT',
      headers: {
        ...githubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        content: Buffer.from(contentUtf8, 'utf8').toString('base64'),
        branch,
        ...(sha ? { sha } : {}),
      }),
    }
  );

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(errBody.message || `GitHub push failed (${res.status})`);
  }

  const data = (await res.json()) as {
    content?: { html_url?: string };
    commit?: { html_url?: string };
  };
  return {
    htmlUrl: data.content?.html_url || `https://github.com/${owner}/${repo}`,
    commitUrl: data.commit?.html_url || `https://github.com/${owner}/${repo}/commits/${branch}`,
  };
}

export async function pushProblemSolutionToGitHub(params: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  layout: GitHubFolderLayout;
  includeReadme: boolean;
  problem: {
    id: number;
    frontendId: string;
    title: string;
    slug: string;
    difficulty: string;
    acRate: number;
    topicTags: string[];
    content: string;
    url: string;
  };
  code: string;
  langSlug: string;
  runtimeMs: number;
  memoryMb: number;
}): Promise<{ codeUrl: string; commitUrl: string; codePath: string }> {
  const {
    token,
    owner,
    repo,
    branch,
    layout,
    includeReadme,
    problem,
    code,
    langSlug,
    runtimeMs,
    memoryMb,
  } = params;

  if (!validateOwnerLogin(owner) || !validateRepoName(repo) || !validateBranchName(branch)) {
    throw new Error('Invalid GitHub repository owner, name, or branch.');
  }

  const { codePath, readmePath } = buildGitHubFilePaths(problem, langSlug, layout);
  const message = buildCommitMessage(problem, langSlug, runtimeMs);

  const codeResult = await upsertGitHubFile({
    token,
    owner,
    repo,
    branch,
    filePath: codePath,
    contentUtf8: code,
    message,
  });

  if (includeReadme) {
    const readmeMd = buildProblemReadmeMarkdown(problem, {
      language: langSlug,
      runtimeMs,
      memoryMb,
    });
    await upsertGitHubFile({
      token,
      owner,
      repo,
      branch,
      filePath: readmePath,
      contentUtf8: readmeMd,
      message: `Docs: Add problem statement for ${problem.frontendId}. ${problem.title} [TruuCode]`,
    });
  }

  return {
    codeUrl: codeResult.htmlUrl,
    commitUrl: codeResult.commitUrl,
    codePath,
  };
}
