export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type ProblemStatus = 'todo' | 'solved' | 'attempted';

export interface ProblemSummary {
  id: number;
  frontendId: string;
  title: string;
  slug: string;
  difficulty: Difficulty;
  category: string;
  acRate: number;
  totalAccepted: string;
  totalSubmission: string;
  likes: number;
  dislikes: number;
  topicTags: string[];
  hasSolution: boolean;
  hasVideoSolution: boolean;
  wasPaidOnly: boolean;
  studyPlans: string[];
  companies: string[];
  frequency: number;
}

export interface CodeSnippet {
  lang: string;
  langSlug: string;
  code: string;
}

export interface SimilarQuestion {
  title: string;
  titleSlug: string;
  difficulty: Difficulty;
}

export interface ParsedTestCase {
  id: string;
  rawInput: string;
  params: Array<{ name: string; value: string }>;
  expectedOutput: string;
  explanation?: string;
}

export interface SqlTableData {
  tableName: string;
  columns: string[];
  rows: string[][];
}

export interface ProblemDetail extends ProblemSummary {
  content: string;
  hints: string[];
  codeSnippets: CodeSnippet[];
  similarQuestions: SimilarQuestion[];
  solutionContent: string | null;
  url: string;
  testCases: ParsedTestCase[];
  sqlTables?: SqlTableData[];
  sqlExpected?: SqlTableData | null;
  sourceNote?: string;
}

export interface TestCaseExecutionResult {
  caseIndex: number;
  passed: boolean;
  inputDisplay: string;
  actualOutput: string;
  expectedOutput: string;
  stdout: string;
  error?: string;
  runtimeMs: number;
}

export interface GitHubPushResult {
  pushed: boolean;
  codeUrl?: string;
  commitUrl?: string;
  codePath?: string;
  error?: string;
}

export interface ExecutionResponse {
  status: 'Accepted' | 'Wrong Answer' | 'Runtime Error' | 'Compile Error' | 'Time Limit Exceeded' | 'Evaluated';
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  memoryMb: number;
  results: TestCaseExecutionResult[];
  compileError?: string;
  note?: string;
  githubPush?: GitHubPushResult;
}

export interface SubmissionRecord {
  id: string;
  problemId: number;
  slug: string;
  title: string;
  language: string;
  status: ExecutionResponse['status'];
  runtimeMs: number;
  memoryMb: number;
  passedCount: number;
  totalCount: number;
  code: string;
  timestamp: string;
  githubUrl?: string;
  githubPath?: string;
}

export interface CustomList {
  id: string;
  name: string;
  slugs: string[];
}

export type GitHubFolderLayout = 'problem-folder' | 'difficulty-folder' | 'flat';

export interface GitHubConfig {
  owner: string;
  repo: string;
  branch: string;
  layout: GitHubFolderLayout;
  autoPush: boolean;
  includeReadme: boolean;
  lastPushAt?: string;
  lastPushUrl?: string;
  lastError?: string;
}

export interface GitHubAuthUser {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubAuthStatus {
  configured: boolean;
  popupOAuthConfigured?: boolean;
  connected: boolean;
  user: GitHubAuthUser | null;
  expectedCallbackUrl: string;
}

export interface GitHubDeviceFlowStartResponse {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface GitHubDeviceFlowPollResponse {
  status: 'pending' | 'connected' | 'expired' | 'error';
  interval?: number;
  user?: GitHubAuthUser;
  error?: string;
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

export interface UserProgress {
  solvedSlugs: string[];
  attemptedSlugs: string[];
  favoriteSlugs: string[];
  solvedDates: Record<string, string[]>; // YYYY-MM-DD -> slugs
  notes: Record<string, string>;
  codeDrafts: Record<string, Record<string, string>>; // slug -> langSlug -> code
  submissions: SubmissionRecord[];
  customLists: CustomList[];
  likedSlugs: string[];
  dislikedSlugs: string[];
  githubConfig?: GitHubConfig;
}

export interface StudyPlanMeta {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  totalCount: number;
  accent: 'amber' | 'emerald' | 'sky' | 'violet';
}

export interface ProblemsListResponse {
  items: ProblemSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categoryCounts: Record<string, number>;
  topicCounts: Array<{ name: string; count: number }>;
  companyCounts: Array<{ name: string; count: number }>;
  studyPlans: StudyPlanMeta[];
}

export interface ProblemFilterQuery {
  search?: string;
  category?: string;
  difficulty?: string;
  status?: string;
  tag?: string;
  studyPlan?: string;
  company?: string;
  listId?: string;
  sortBy?: 'id' | 'acRate' | 'difficulty' | 'likes' | 'frequency';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}
