import fs from 'node:fs';
import path from 'node:path';
import type { GitHubConfig, SubmissionRecord, UserProgress } from '../src/shared/types.ts';

const PROGRESS_FILE = path.resolve(process.cwd(), 'data', 'user-progress.json');

export const DEFAULT_GITHUB_CONFIG: GitHubConfig = {
  owner: '',
  repo: '',
  branch: 'main',
  layout: 'problem-folder',
  autoPush: true,
  includeReadme: true,
};

const DEFAULT_PROGRESS: UserProgress = {
  solvedSlugs: [],
  attemptedSlugs: [],
  favoriteSlugs: [],
  solvedDates: {},
  notes: {},
  codeDrafts: {},
  submissions: [],
  customLists: [
    { id: 'to-review', name: 'To Review', slugs: [] },
  ],
  likedSlugs: [],
  dislikedSlugs: [],
  githubConfig: { ...DEFAULT_GITHUB_CONFIG },
};

export function readUserProgress(): UserProgress {
  try {
    if (!fs.existsSync(PROGRESS_FILE)) {
      fs.writeFileSync(PROGRESS_FILE, JSON.stringify(DEFAULT_PROGRESS, null, 2), 'utf8');
      return structuredClone(DEFAULT_PROGRESS);
    }
    const raw = fs.readFileSync(PROGRESS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      ...structuredClone(DEFAULT_PROGRESS),
      ...parsed,
      githubConfig: {
        ...DEFAULT_GITHUB_CONFIG,
        ...(parsed.githubConfig || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function writeUserProgress(progress: UserProgress): UserProgress {
  fs.mkdirSync(path.dirname(PROGRESS_FILE), { recursive: true });
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2), 'utf8');
  return progress;
}

export function updateGithubConfigInStore(patch: Partial<GitHubConfig>): UserProgress {
  const current = readUserProgress();
  current.githubConfig = {
    ...DEFAULT_GITHUB_CONFIG,
    ...(current.githubConfig || {}),
    ...patch,
  };
  return writeUserProgress(current);
}

export function attachGithubUrlToSubmission(
  submissionId: string,
  githubUrl: string,
  githubPath: string
): UserProgress {
  const current = readUserProgress();
  current.submissions = current.submissions.map((sub) =>
    sub.id === submissionId ? { ...sub, githubUrl, githubPath } : sub
  );
  return writeUserProgress(current);
}

export function recordSubmissionInStore(record: SubmissionRecord, dateKey: string): UserProgress {
  const current = readUserProgress();
  current.submissions = [record, ...current.submissions].slice(0, 300);

  if (record.status === 'Accepted') {
    if (!current.solvedSlugs.includes(record.slug)) {
      current.solvedSlugs.push(record.slug);
    }
    current.attemptedSlugs = current.attemptedSlugs.filter((s) => s !== record.slug);
    const daySlugs = current.solvedDates[dateKey] || [];
    if (!daySlugs.includes(record.slug)) {
      current.solvedDates[dateKey] = [...daySlugs, record.slug];
    }
  } else {
    if (!current.solvedSlugs.includes(record.slug) && !current.attemptedSlugs.includes(record.slug)) {
      current.attemptedSlugs.push(record.slug);
    }
  }

  return writeUserProgress(current);
}
