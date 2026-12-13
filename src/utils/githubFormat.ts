import { htmlToStructuredText } from './problemParser.ts';

export type GitHubFolderLayout = 'problem-folder' | 'difficulty-folder' | 'flat';

const LANG_EXTENSION_MAP: Record<string, string> = {
  javascript: 'js',
  typescript: 'ts',
  python3: 'py',
  python: 'py',
  pythondata: 'py',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  golang: 'go',
  rust: 'rs',
  mysql: 'sql',
  postgresql: 'sql',
  mssql: 'sql',
  oraclesql: 'sql',
  bash: 'sh',
  ruby: 'rb',
  swift: 'swift',
  kotlin: 'kt',
  scala: 'scala',
  php: 'php',
  dart: 'dart',
  csharp: 'cs',
};

export function getExtensionForLang(langSlug: string): string {
  return LANG_EXTENSION_MAP[langSlug] || 'txt';
}

export function validateRepoName(name: string): boolean {
  return /^[A-Za-z0-9._-]{1,100}$/.test(name) && name !== '.' && name !== '..';
}

export function validateOwnerLogin(owner: string): boolean {
  return /^[A-Za-z0-9-]{1,39}$/.test(owner);
}

export function validateBranchName(branch: string): boolean {
  return /^[A-Za-z0-9._/-]{1,80}$/.test(branch) && !branch.includes('..') && !branch.startsWith('/');
}

export function buildGitHubFilePaths(
  problem: { id: number; slug: string; difficulty: string },
  langSlug: string,
  layout: GitHubFolderLayout = 'problem-folder'
): { codePath: string; readmePath: string } {
  const paddedId = String(problem.id).padStart(4, '0');
  const folderSlug = `${paddedId}-${problem.slug}`;
  const ext = getExtensionForLang(langSlug);

  if (layout === 'flat') {
    return {
      codePath: `${folderSlug}.${ext}`,
      readmePath: `${folderSlug}.md`,
    };
  }
  if (layout === 'difficulty-folder') {
    const diffDir = ['Easy', 'Medium', 'Hard'].includes(problem.difficulty)
      ? problem.difficulty
      : 'Medium';
    return {
      codePath: `${diffDir}/${folderSlug}/${folderSlug}.${ext}`,
      readmePath: `${diffDir}/${folderSlug}/README.md`,
    };
  }
  return {
    codePath: `${folderSlug}/${folderSlug}.${ext}`,
    readmePath: `${folderSlug}/README.md`,
  };
}

export function buildCommitMessage(
  problem: { frontendId: string; title: string },
  langSlug: string,
  runtimeMs: number
): string {
  return `Solved ${problem.frontendId}. ${problem.title} (${langSlug}, ${runtimeMs}ms) [TruuCode]`;
}

export function buildProblemReadmeMarkdown(
  problem: {
    frontendId: string;
    title: string;
    url: string;
    difficulty: string;
    acRate: number;
    topicTags: string[];
    content: string;
  },
  meta: {
    language: string;
    runtimeMs: number;
    memoryMb: number;
  }
): string {
  const cleanDescription = htmlToStructuredText(problem.content || '').trim();
  const tagsLine = problem.topicTags.length > 0 ? problem.topicTags.join(', ') : 'General';
  return `# [${problem.frontendId}. ${problem.title}](${problem.url})

- **Difficulty:** ${problem.difficulty}
- **Acceptance Rate:** ${problem.acRate.toFixed(1)}%
- **Topics:** ${tagsLine}
- **Language:** ${meta.language}
- **Runtime:** ${meta.runtimeMs} ms | **Memory:** ${meta.memoryMb.toFixed(1)} MB
- **Synced via:** TruuCode GitHub Connector

---

## Problem Description

${cleanDescription}
`;
}

export function buildGitHubNewFileUrl(params: {
  owner: string;
  repo: string;
  branch?: string;
  problem: { id: number; frontendId: string; title: string; slug: string; difficulty: string };
  langSlug: string;
  layout?: GitHubFolderLayout;
  code: string;
  runtimeMs?: number;
}): { url: string; codePath: string } | null {
  const owner = params.owner.trim();
  const repo = params.repo.trim();
  const branch = (params.branch || 'main').trim() || 'main';
  if (!validateOwnerLogin(owner) || !validateRepoName(repo) || !validateBranchName(branch)) {
    return null;
  }

  const { codePath } = buildGitHubFilePaths(
    params.problem,
    params.langSlug,
    params.layout || 'problem-folder'
  );
  const message = buildCommitMessage(
    params.problem,
    params.langSlug,
    params.runtimeMs ?? 0
  );

  const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');
  const baseUrl = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/new/${encodedBranch}`;
  const search = new URLSearchParams({
    filename: codePath,
    value: params.code.slice(0, 6000),
    message,
  });

  return {
    url: `${baseUrl}?${search.toString()}`,
    codePath,
  };
}

