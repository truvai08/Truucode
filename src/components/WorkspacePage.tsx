import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Github,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Shuffle,
  Star,
  StickyNote,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  ExecutionResponse,
  GitHubAuthStatus,
  GitHubPushResult,
  ParsedTestCase,
  ProblemDetail,
  SubmissionRecord,
  UserProgress,
} from '../shared/types.ts';
import { buildGitHubFilePaths, buildGitHubNewFileUrl } from '../utils/githubFormat.ts';
import { CodeEditor } from './CodeEditor.tsx';

interface WorkspacePageProps {
  slug: string;
  progress: UserProgress;
  isDark: boolean;
  onToggleTheme: () => void;
  onBackToList: () => void;
  onOpenProblem: (slugOrId: string) => void;
  onPickRandom: () => void;
  onSaveDraft: (slug: string, langSlug: string, code: string) => void;
  onSaveNote: (slug: string, note: string) => void;
  onToggleFavorite: (slug: string) => void;
  onToggleVote: (slug: string, kind: 'like' | 'dislike') => void;
  onExecutionComplete: (updatedProgress?: UserProgress) => void;
  githubAuthStatus: GitHubAuthStatus;
  onOpenGitHubModal: () => void;
}

type LeftTab = 'description' | 'editorial' | 'submissions' | 'notes';
type ConsoleTab = 'testcase' | 'result';

export function WorkspacePage({
  slug,
  progress,
  isDark,
  onToggleTheme,
  onBackToList,
  onOpenProblem,
  onPickRandom,
  onSaveDraft,
  onSaveNote,
  onToggleFavorite,
  onToggleVote,
  onExecutionComplete,
  githubAuthStatus,
  onOpenGitHubModal,
}: WorkspacePageProps) {
  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [leftTab, setLeftTab] = useState<LeftTab>('description');
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>('testcase');
  const [consoleExpanded, setConsoleExpanded] = useState(false);

  const [langSlug, setLangSlug] = useState<string>('javascript');
  const [code, setCode] = useState<string>('');
  const [fontSize, setFontSize] = useState<number>(13.5);
  const [copied, setCopied] = useState(false);

  const [testCases, setTestCases] = useState<ParsedTestCase[]>([]);
  const [activeCaseIdx, setActiveCaseIdx] = useState(0);

  const [running, setRunning] = useState(false);
  const [execution, setExecution] = useState<ExecutionResponse | null>(null);
  const [pushingToGithub, setPushingToGithub] = useState(false);
  const [manualPushResult, setManualPushResult] = useState<GitHubPushResult | null>(null);

  const [showTags, setShowTags] = useState(false);
  const [openHints, setOpenHints] = useState<Record<number, boolean>>({});
  const [noteText, setNoteText] = useState('');

  // Study timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setExecution(null);
    setManualPushResult(null);
    setConsoleTab('testcase');
    setLeftTab('description');
    setActiveCaseIdx(0);
    setOpenHints({});

    fetch(`/api/problems/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Problem could not be loaded');
        return (await r.json()) as ProblemDetail;
      })
      .then((detail) => {
        if (!active) return;
        setProblem(detail);

        const defaultCases: ParsedTestCase[] =
          detail.testCases.length > 0
            ? detail.testCases
            : [
                {
                  id: 'case-1',
                  rawInput: 'nums = [1, 2, 3]',
                  params: [{ name: 'nums', value: '[1, 2, 3]' }],
                  expectedOutput: '',
                },
              ];
        setTestCases(defaultCases);

        // Choose default language
        const available = detail.codeSnippets || [];
        const preferredOrder =
          detail.category === 'Database'
            ? ['mysql', 'postgresql']
            : ['javascript', 'python3', 'typescript', 'cpp'];
        const chosen =
          preferredOrder.find((l) => available.some((s) => s.langSlug === l)) ||
          available[0]?.langSlug ||
          'javascript';
        setLangSlug(chosen);

        const savedDraft = progress.codeDrafts[detail.slug]?.[chosen];
        const starter =
          available.find((s) => s.langSlug === chosen)?.code || '';
        setCode(savedDraft ?? starter);
        setNoteText(progress.notes[detail.slug] || '');
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load problem');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const handleLanguageChange = (nextLang: string) => {
    if (!problem) return;
    onSaveDraft(problem.slug, langSlug, code);
    setLangSlug(nextLang);
    const saved = progress.codeDrafts[problem.slug]?.[nextLang];
    const starter =
      problem.codeSnippets.find((s) => s.langSlug === nextLang)?.code || '';
    setCode(saved ?? starter);
  };

  const handleCodeChange = (nextCode: string) => {
    setCode(nextCode);
    if (problem) {
      onSaveDraft(problem.slug, langSlug, nextCode);
    }
  };

  const handleResetStarter = () => {
    if (!problem) return;
    const starter =
      problem.codeSnippets.find((s) => s.langSlug === langSlug)?.code || '';
    setCode(starter);
    onSaveDraft(problem.slug, langSlug, starter);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const executeCode = async (mode: 'run' | 'submit') => {
    if (!problem || running) return;
    setRunning(true);
    setManualPushResult(null);
    setConsoleTab('result');

    try {
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: problem.slug,
          code,
          langSlug,
          mode,
          customTestCases: testCases,
        }),
      });
      const data = (await res.json()) as {
        execution?: ExecutionResponse;
        progress?: UserProgress;
        error?: string;
      };
      if (data.execution) {
        setExecution(data.execution);
      } else if (data.error) {
        setExecution({
          status: 'Runtime Error',
          passedCount: 0,
          totalCount: testCases.length,
          runtimeMs: 0,
          memoryMb: 0,
          results: [],
          compileError: data.error,
        });
      }
      if (data.progress) {
        onExecutionComplete(data.progress);
      }
    } catch (err) {
      setExecution({
        status: 'Runtime Error',
        passedCount: 0,
        totalCount: testCases.length,
        runtimeMs: 0,
        memoryMb: 0,
        results: [],
        compileError: err instanceof Error ? err.message : 'Execution request failed',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleDownloadSolution = () => {
    if (!problem) return;
    const { codePath } = buildGitHubFilePaths(
      problem,
      langSlug,
      progress.githubConfig?.layout || 'problem-folder'
    );
    const filename = codePath.split('/').pop() || `${problem.slug}.txt`;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleManualGitHubPush = async () => {
    if (!problem || pushingToGithub) return;
    const cfg = progress.githubConfig;
    if (!githubAuthStatus.connected) {
      if (cfg?.owner && cfg?.repo) {
        setManualPushResult(null);
        setConsoleTab('result');
        return;
      }
      onOpenGitHubModal();
      return;
    }
    if (!cfg?.repo) {
      onOpenGitHubModal();
      return;
    }
    setPushingToGithub(true);
    setManualPushResult(null);
    setConsoleTab('result');
    try {
      const res = await fetch('/api/github/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: problem.slug,
          code,
          langSlug,
          runtimeMs: execution?.runtimeMs || 0,
          memoryMb: execution?.memoryMb || 0,
        }),
      });
      const data = (await res.json()) as {
        push?: GitHubPushResult;
        progress?: UserProgress;
        error?: string;
      };
      if (res.ok && data.push) {
        setManualPushResult(data.push);
      } else {
        setManualPushResult({
          pushed: false,
          error: data.error || 'Could not push solution to GitHub',
        });
      }
      if (data.progress) {
        onExecutionComplete(data.progress);
      }
    } catch (err) {
      setManualPushResult({
        pushed: false,
        error: err instanceof Error ? err.message : 'GitHub push failed',
      });
    } finally {
      setPushingToGithub(false);
    }
  };

  const problemSubmissions = useMemo<SubmissionRecord[]>(() => {
    if (!problem) return [];
    return progress.submissions.filter((s) => s.slug === problem.slug);
  }, [progress.submissions, problem]);

  const isSolved = problem ? progress.solvedSlugs.includes(problem.slug) : false;
  const isFav = problem ? progress.favoriteSlugs.includes(problem.slug) : false;
  const isLiked = problem ? progress.likedSlugs.includes(problem.slug) : false;
  const isDisliked = problem ? progress.dislikedSlugs.includes(problem.slug) : false;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleParamEdit = (caseIdx: number, paramIdx: number, nextVal: string) => {
    setTestCases((prev) =>
      prev.map((tc, idx) => {
        if (idx !== caseIdx) return tc;
        const nextParams = tc.params.map((p, pi) =>
          pi === paramIdx ? { ...p, value: nextVal } : p
        );
        return {
          ...tc,
          params: nextParams,
          rawInput: nextParams.map((p) => `${p.name} = ${p.value}`).join(', '),
        };
      })
    );
  };

  const handleAddCustomCase = () => {
    const template = testCases[0];
    const newCase: ParsedTestCase = {
      id: `case-${Date.now()}`,
      rawInput: template?.rawInput || '',
      params: template ? template.params.map((p) => ({ ...p })) : [{ name: 'input', value: '[]' }],
      expectedOutput: template?.expectedOutput || '',
    };
    setTestCases((prev) => [...prev, newCase]);
    setActiveCaseIdx(testCases.length);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#1a1a1a] flex items-center justify-center">
        <div className="text-sm text-neutral-500 dark:text-neutral-400">
          Loading problem workspace...
        </div>
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#1a1a1a] flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm font-medium text-neutral-900 dark:text-white">
          {error || 'Problem not found'}
        </p>
        <button
          type="button"
          onClick={onBackToList}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#ffa116] text-neutral-950"
        >
          Back to All 4,138 Problems
        </button>
      </div>
    );
  }

  const diffColor =
    problem.difficulty === 'Easy'
      ? 'text-[#00b8a3]'
      : problem.difficulty === 'Medium'
        ? 'text-[#ffc01e]'
        : 'text-[#ff375f]';

  const activeCase = testCases[activeCaseIdx] || testCases[0];

  return (
    <div className="h-screen flex flex-col bg-[#f0f2f5] dark:bg-[#0f0f0f] text-neutral-900 dark:text-[#eff1f6] overflow-hidden">
      {/* Workspace Top Bar */}
      <header className="h-[48px] shrink-0 px-3 sm:px-4 bg-white dark:bg-[#1a1a1a] border-b border-neutral-200 dark:border-[#2c2c2c] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#2a2a2a] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Problem List
          </button>

          <div className="flex items-center gap-0.5 border border-neutral-200 dark:border-[#333333] rounded-lg overflow-hidden">
            <button
              type="button"
              disabled={problem.id <= 1}
              onClick={() => onOpenProblem(String(Math.max(1, problem.id - 1)))}
              aria-label="Previous problem"
              className="p-1.5 hover:bg-neutral-100 dark:hover:bg-[#2a2a2a] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={problem.id >= 4138}
              onClick={() => onOpenProblem(String(Math.min(4138, problem.id + 1)))}
              aria-label="Next problem"
              className="p-1.5 hover:bg-neutral-100 dark:hover:bg-[#2a2a2a] disabled:opacity-40 border-l border-neutral-200 dark:border-[#333333]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onPickRandom}
            aria-label="Random problem"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#2a2a2a]"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center Run / Submit Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={running}
            onClick={() => executeCode('run')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-neutral-200 dark:bg-[#2d2d2d] text-neutral-900 dark:text-neutral-100 hover:bg-neutral-300 dark:hover:bg-[#3a3a3a] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 text-[#ffa116]" />
            {running ? 'Running...' : 'Run'}
          </button>

          <button
            type="button"
            disabled={running}
            onClick={() => executeCode('submit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2cbb5d] hover:bg-[#26a351] text-white disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Submit
          </button>
        </div>

        {/* Right GitHub, Timer, Favorite & Theme */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenGitHubModal}
            aria-label="Open GitHub Connector"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              githubAuthStatus.connected || (progress.githubConfig?.owner && progress.githubConfig?.repo)
                ? 'border-[#00b8a3]/50 bg-[#00b8a3]/10 text-[#00b8a3] hover:bg-[#00b8a3]/20'
                : 'border-neutral-200 dark:border-[#3c3c3c] text-neutral-600 dark:text-neutral-300 hover:border-[#ffa116] hover:text-[#ffa116]'
            }`}
          >
            <Github className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {githubAuthStatus.connected && githubAuthStatus.user
                ? `@${githubAuthStatus.user.login}`
                : progress.githubConfig?.repo
                  ? progress.githubConfig.repo
                  : 'GitHub'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTimerRunning((v) => !v)}
            title={timerRunning ? 'Pause study timer' : 'Start study timer'}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-[#262626] hover:bg-neutral-200 dark:hover:bg-[#333333]"
          >
            {timerRunning ? <Pause className="w-3 h-3 text-[#ffa116]" /> : <Clock className="w-3 h-3" />}
            {formatTimer(elapsedSec)}
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(problem.slug)}
            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#2a2a2a]"
          >
            <Star
              className={`w-4 h-4 ${
                isFav ? 'fill-[#ffc01e] text-[#ffc01e]' : 'text-neutral-400'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#2a2a2a]"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split-Pane IDE Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2 p-2 overflow-hidden">
        {/* Left Pane: Description / Editorial / Submissions / Notes */}
        <section className="w-full lg:w-[46%] h-[42vh] lg:h-full flex flex-col rounded-xl border border-neutral-200 dark:border-[#2c2c2c] bg-white dark:bg-[#262626] overflow-hidden">
          {/* Pane Tabs */}
          <div className="h-[40px] shrink-0 px-2 bg-neutral-50 dark:bg-[#2b2b2b] border-b border-neutral-200 dark:border-[#333333] flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'description', label: 'Description', Icon: FileText },
                { id: 'editorial', label: 'Editorial', Icon: BookOpen },
                { id: 'submissions', label: `Submissions (${problemSubmissions.length})`, Icon: History },
                { id: 'notes', label: 'Notes', Icon: StickyNote },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = leftTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLeftTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#1e1e1e] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Left Pane Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {leftTab === 'description' && (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-lg font-bold text-neutral-900 dark:text-white leading-snug">
                    {problem.frontendId}. {problem.title}
                  </h1>
                  {isSolved && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#00b8a3] shrink-0 mt-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Solved
                    </span>
                  )}
                </div>

                {/* Unboxed metadata strip */}
                <div className="mt-2.5 mb-4 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className={`font-semibold ${diffColor}`}>{problem.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>{problem.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Acceptance {problem.acRate.toFixed(1)}%</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#00b8a3] font-medium">Unlocked</span>
                  {problem.topicTags.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setShowTags((v) => !v)}
                        className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:text-[#ffa116]"
                      >
                        Topics ({problem.topicTags.length})
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>

                {showTags && problem.topicTags.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-1.5 pb-3 border-b border-neutral-200 dark:border-[#333333]">
                    {problem.topicTags.map((tag) => (
                      <span
                        key={tag}
                        className="text-xs px-2 py-0.5 rounded bg-neutral-100 dark:bg-[#333333] text-neutral-700 dark:text-neutral-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Problem HTML Content */}
                <div
                  className="lc-description text-neutral-800 dark:text-[#e5e7eb]"
                  dangerouslySetInnerHTML={{ __html: problem.content }}
                />

                {/* Hints Accordion */}
                {problem.hints.length > 0 && (
                  <div className="mt-6 border-t border-neutral-200 dark:border-[#333333] pt-4 flex flex-col gap-2">
                    {problem.hints.map((hint, i) => {
                      const open = Boolean(openHints[i]);
                      return (
                        <div
                          key={i}
                          className="rounded-lg border border-neutral-200 dark:border-[#353535] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenHints((prev) => ({ ...prev, [i]: !prev[i] }))
                            }
                            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#2d2d2d]"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Lightbulb className="w-3.5 h-3.5 text-[#ffa116]" />
                              Hint {i + 1}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                            />
                          </button>
                          {open && (
                            <div
                              className="px-3.5 pb-3 pt-1 text-xs text-neutral-600 dark:text-neutral-300 lc-description"
                              dangerouslySetInnerHTML={{ __html: hint }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Similar Questions */}
                {problem.similarQuestions.length > 0 && (
                  <div className="mt-6 border-t border-neutral-200 dark:border-[#333333] pt-4">
                    <h2 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-2">
                      Similar Questions
                    </h2>
                    <div className="flex flex-col gap-1.5">
                      {problem.similarQuestions.slice(0, 6).map((sq) => (
                        <button
                          key={sq.titleSlug}
                          type="button"
                          onClick={() => onOpenProblem(sq.titleSlug)}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-50 dark:bg-[#222222] hover:bg-neutral-100 dark:hover:bg-[#303030] text-xs text-left transition-colors"
                        >
                          <span className="font-medium text-neutral-800 dark:text-neutral-200">
                            {sq.title}
                          </span>
                          <span
                            className={
                              sq.difficulty === 'Easy'
                                ? 'text-[#00b8a3]'
                                : sq.difficulty === 'Medium'
                                  ? 'text-[#ffc01e]'
                                  : 'text-[#ff375f]'
                            }
                          >
                            {sq.difficulty}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Footer Likes / Stats */}
                <div className="mt-6 pt-4 border-t border-neutral-200 dark:border-[#333333] flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleVote(problem.slug, 'like')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors font-mono tabular-nums ${
                        isLiked
                          ? 'border-[#00b8a3] text-[#00b8a3] bg-[#00b8a3]/10'
                          : 'border-neutral-200 dark:border-[#383838] hover:bg-neutral-100 dark:hover:bg-[#333333]'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {(problem.likes + (isLiked ? 1 : 0)).toLocaleString()}
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleVote(problem.slug, 'dislike')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors font-mono tabular-nums ${
                        isDisliked
                          ? 'border-[#ff375f] text-[#ff375f] bg-[#ff375f]/10'
                          : 'border-neutral-200 dark:border-[#383838] hover:bg-neutral-100 dark:hover:bg-[#333333]'
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      {(problem.dislikes + (isDisliked ? 1 : 0)).toLocaleString()}
                    </button>
                  </div>

                  <span className="font-mono tabular-nums">
                    {problem.totalAccepted} / {problem.totalSubmission}
                  </span>
                </div>
              </div>
            )}

            {leftTab === 'editorial' && (
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-white mb-3">
                  Editorial & Study Guide (Unlocked Free)
                </h2>
                {problem.solutionContent ? (
                  <div
                    className="lc-description text-neutral-800 dark:text-[#e5e7eb]"
                    dangerouslySetInnerHTML={{ __html: problem.solutionContent }}
                  />
                ) : (
                  <div className="text-sm text-neutral-600 dark:text-neutral-300 space-y-3">
                    <p>
                      Key concepts for <strong>{problem.title}</strong>:{' '}
                      {problem.topicTags.join(', ') || problem.category}.
                    </p>
                    {problem.hints.length > 0 && (
                      <div className="space-y-2">
                        <p className="font-semibold text-neutral-900 dark:text-white">
                          Step-by-step Hints:
                        </p>
                        {problem.hints.map((h, i) => (
                          <div
                            key={i}
                            className="p-3 rounded-lg bg-neutral-50 dark:bg-[#202020] lc-description"
                            dangerouslySetInnerHTML={{ __html: h }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'submissions' && (
              <div className="flex flex-col gap-2.5">
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Your Submissions
                </h2>
                {problemSubmissions.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 py-8 text-center">
                    No submissions yet for this problem. Write your solution and click Submit to test and record your attempt.
                  </p>
                ) : (
                  problemSubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-lg border border-neutral-200 dark:border-[#353535] p-3 flex items-center justify-between gap-3 bg-neutral-50 dark:bg-[#202020]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-semibold ${
                              sub.status === 'Accepted' ? 'text-[#00b8a3]' : 'text-[#ff375f]'
                            }`}
                          >
                            {sub.status}
                          </span>
                          {sub.githubUrl && (
                            <a
                              href={sub.githubUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00b8a3] hover:underline"
                            >
                              GitHub <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums mt-0.5">
                          {sub.language} · {sub.runtimeMs} ms · {sub.memoryMb.toFixed(1)} MB ·{' '}
                          {new Date(sub.timestamp).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLangSlug(sub.language);
                          setCode(sub.code);
                        }}
                        className="px-2.5 py-1 rounded border border-neutral-300 dark:border-[#404040] text-xs hover:border-[#ffa116] hover:text-[#ffa116] shrink-0"
                      >
                        Load Code
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {leftTab === 'notes' && (
              <div className="flex flex-col h-full gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
                    Personal Study Notes
                  </h2>
                  <span className="text-[11px] text-neutral-500">Auto-saved locally</span>
                </div>
                <textarea
                  value={noteText}
                  onChange={(e) => {
                    setNoteText(e.target.value);
                    onSaveNote(problem.slug, e.target.value);
                  }}
                  placeholder="Write time/space complexity notes, edge cases, or pattern takeaways..."
                  className="w-full flex-1 min-h-[260px] p-3 rounded-lg border border-neutral-200 dark:border-[#383838] bg-neutral-50 dark:bg-[#1e1e1e] text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#ffa116] resize-none"
                />
              </div>
            )}
          </div>
        </section>

        {/* Right Pane: Code Editor + Console */}
        <section className="flex-1 min-w-0 h-full flex flex-col gap-2 overflow-hidden">
          {/* Code Editor Panel */}
          {!consoleExpanded && (
            <div className="flex-1 min-h-[200px] flex flex-col rounded-xl border border-neutral-200 dark:border-[#2c2c2c] bg-white dark:bg-[#262626] overflow-hidden">
              {/* Editor Toolbar */}
              <div className="h-[40px] shrink-0 px-3 bg-neutral-50 dark:bg-[#2b2b2b] border-b border-neutral-200 dark:border-[#333333] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Programming language"
                    value={langSlug}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium border border-neutral-200 dark:border-[#3c3c3c] bg-white dark:bg-[#1f1f1f] text-neutral-900 dark:text-white focus:outline-none focus:border-[#ffa116]"
                  >
                    {(problem.codeSnippets || []).map((snip) => (
                      <option key={snip.langSlug} value={snip.langSlug}>
                        {snip.lang}
                      </option>
                    ))}
                  </select>
                  <span className="hidden sm:inline text-[11px] text-neutral-400">
                    Ctrl+Enter Run · Ctrl+Shift+Enter Submit
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Editor font size"
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="px-2 py-1 rounded text-xs border border-neutral-200 dark:border-[#3c3c3c] bg-white dark:bg-[#1f1f1f] text-neutral-600 dark:text-neutral-300"
                  >
                    <option value={12.5}>12px</option>
                    <option value={13.5}>14px</option>
                    <option value={15.5}>16px</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleManualGitHubPush}
                    disabled={pushingToGithub}
                    title="Push current solution to GitHub"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-neutral-200 dark:border-[#3c3c3c] text-neutral-700 dark:text-neutral-200 hover:border-[#00b8a3] hover:text-[#00b8a3] disabled:opacity-50 whitespace-nowrap"
                  >
                    {pushingToGithub ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Upload className="w-3 h-3" />
                    )}
                    <span className="hidden sm:inline">Push</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label="Copy code"
                    className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-[#383838]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#00b8a3]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleResetStarter}
                    title="Reset to default code template"
                    aria-label="Reset code"
                    className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-[#383838]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <CodeEditor
                value={code}
                onChange={handleCodeChange}
                langSlug={langSlug}
                fontSize={fontSize}
                onRun={() => executeCode('run')}
                onSubmit={() => executeCode('submit')}
              />
            </div>
          )}

          {/* Bottom Console: Testcase & Test Result */}
          <div
            className={`${
              consoleExpanded ? 'flex-1' : 'h-[248px] shrink-0'
            } flex flex-col rounded-xl border border-neutral-200 dark:border-[#2c2c2c] bg-white dark:bg-[#262626] overflow-hidden`}
          >
            <div className="h-[38px] shrink-0 px-3 bg-neutral-50 dark:bg-[#2b2b2b] border-b border-neutral-200 dark:border-[#333333] flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setConsoleTab('testcase')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    consoleTab === 'testcase'
                      ? 'bg-white dark:bg-[#1e1e1e] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  Testcase
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab('result')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    consoleTab === 'result'
                      ? 'bg-white dark:bg-[#1e1e1e] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  Test Result
                </button>
              </div>

              <button
                type="button"
                onClick={() => setConsoleExpanded((v) => !v)}
                aria-label={consoleExpanded ? 'Restore console size' : 'Maximize console'}
                className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                {consoleExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 text-xs">
              {consoleTab === 'testcase' && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {testCases.map((tc, idx) => (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => setActiveCaseIdx(idx)}
                        className={`px-3 py-1 rounded-md font-medium transition-colors ${
                          idx === activeCaseIdx
                            ? 'bg-neutral-200 dark:bg-[#3c3c3c] text-neutral-900 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#333333]'
                        }`}
                      >
                        Case {idx + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddCustomCase}
                      aria-label="Add custom test case"
                      className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#333333]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {activeCase && (
                    <div className="flex flex-col gap-2.5">
                      {activeCase.params.map((p, pi) => (
                        <div key={`${activeCase.id}-${p.name}-${pi}`}>
                          <label className="block text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
                            {p.name} =
                          </label>
                          <input
                            type="text"
                            value={p.value}
                            onChange={(e) => handleParamEdit(activeCaseIdx, pi, e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg font-mono text-xs border border-neutral-200 dark:border-[#3a3a3a] bg-neutral-50 dark:bg-[#1e1e1e] text-neutral-900 dark:text-white focus:outline-none focus:border-[#ffa116]"
                          />
                        </div>
                      ))}

                      <div>
                        <label className="block text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
                          Expected Output
                        </label>
                        <input
                          type="text"
                          value={activeCase.expectedOutput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTestCases((prev) =>
                              prev.map((tc, i) =>
                                i === activeCaseIdx ? { ...tc, expectedOutput: val } : tc
                              )
                            );
                          }}
                          className="w-full px-3 py-1.5 rounded-lg font-mono text-xs border border-neutral-200 dark:border-[#3a3a3a] bg-neutral-50 dark:bg-[#1e1e1e] text-neutral-900 dark:text-white focus:outline-none focus:border-[#ffa116]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {consoleTab === 'result' && (
                <div>
                  {(manualPushResult || execution?.githubPush) && (() => {
                    const ghRes = manualPushResult || execution?.githubPush;
                    if (!ghRes) return null;
                    return (
                      <div
                        className={`mb-3 px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
                          ghRes.pushed
                            ? 'bg-[#00b8a3]/10 border-[#00b8a3]/30 text-[#00b8a3]'
                            : 'bg-[#ff375f]/10 border-[#ff375f]/30 text-[#ff375f]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Github className="w-3.5 h-3.5" />
                          {ghRes.pushed
                            ? `Pushed to GitHub (${ghRes.codePath || 'synced'})`
                            : ghRes.error || 'GitHub push failed'}
                        </span>
                        {ghRes.pushed && ghRes.codeUrl ? (
                          <a
                            href={ghRes.codeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold underline"
                          >
                            View on GitHub <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenGitHubModal}
                            className="underline font-semibold"
                          >
                            GitHub Settings
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {!githubAuthStatus.connected &&
                    !manualPushResult?.pushed &&
                    !execution?.githubPush?.pushed &&
                    problem &&
                    (() => {
                      const cfg = progress.githubConfig;
                      const quickCommit =
                        cfg?.owner && cfg?.repo
                          ? buildGitHubNewFileUrl({
                              owner: cfg.owner,
                              repo: cfg.repo,
                              branch: cfg.branch,
                              problem,
                              langSlug,
                              layout: cfg.layout,
                              code,
                              runtimeMs: execution?.runtimeMs,
                            })
                          : null;

                      if (!quickCommit && (!execution || (execution.status !== 'Accepted' && execution.status !== 'Evaluated'))) {
                        return null;
                      }

                      return (
                        <div className="mb-3 px-3 py-2 rounded-lg border border-neutral-200 dark:border-[#383838] bg-neutral-50 dark:bg-[#1f1f1f] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-200">
                            <Github className="w-3.5 h-3.5 text-[#ffa116]" />
                            {quickCommit
                              ? `Ready to commit ${quickCommit.codePath} to ${cfg?.owner}/${cfg?.repo}`
                              : 'Save your GitHub username & repo to commit solutions in 1 click.'}
                          </span>
                          <div className="flex items-center gap-2">
                            {quickCommit ? (
                              <a
                                href={quickCommit.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2cbb5d] hover:bg-[#26a351] text-white font-semibold"
                              >
                                Commit on GitHub <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={onOpenGitHubModal}
                                className="px-2.5 py-1 rounded bg-[#ffa116] text-neutral-950 font-semibold"
                              >
                                Set GitHub Repo
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleDownloadSolution}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-[#404040] text-neutral-700 dark:text-neutral-200 hover:border-[#ffa116]"
                            >
                              <Download className="w-3 h-3" />
                              Download
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                  {running ? (
                    <div className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                      Executing test cases...
                    </div>
                  ) : !execution ? (
                    <div className="py-8 text-center text-neutral-500 dark:text-neutral-400">
                      You must run your code first. Click <strong>Run</strong> or <strong>Submit</strong> above.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {execution.status === 'Accepted' || execution.status === 'Evaluated' ? (
                            <CheckCircle2 className="w-5 h-5 text-[#00b8a3]" />
                          ) : (
                            <XCircle className="w-5 h-5 text-[#ff375f]" />
                          )}
                          <span
                            className={`text-base font-bold ${
                              execution.status === 'Accepted' || execution.status === 'Evaluated'
                                ? 'text-[#00b8a3]'
                                : 'text-[#ff375f]'
                            }`}
                          >
                            {execution.status}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                            ({execution.passedCount}/{execution.totalCount} cases)
                          </span>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                          Runtime: {execution.runtimeMs} ms · Memory: {execution.memoryMb.toFixed(1)} MB
                        </span>
                      </div>

                      {execution.note && (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {execution.note}
                        </p>
                      )}

                      {execution.compileError && (
                        <pre className="p-3 rounded-lg bg-[#ff375f]/10 border border-[#ff375f]/30 text-[#ff375f] font-mono text-xs whitespace-pre-wrap overflow-x-auto">
                          {execution.compileError}
                        </pre>
                      )}

                      {execution.results.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {execution.results.map((r, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setActiveCaseIdx(idx)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium ${
                                  idx === activeCaseIdx
                                    ? 'bg-neutral-200 dark:bg-[#3c3c3c] text-neutral-900 dark:text-white'
                                    : 'bg-neutral-100 dark:bg-[#2e2e2e] text-neutral-600 dark:text-neutral-300'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    r.passed ? 'bg-[#00b8a3]' : 'bg-[#ff375f]'
                                  }`}
                                />
                                Case {idx + 1}
                              </button>
                            ))}
                          </div>

                          {(() => {
                            const resItem =
                              execution.results[activeCaseIdx] || execution.results[0];
                            if (!resItem) return null;
                            return (
                              <div className="flex flex-col gap-2 font-mono">
                                <div className="p-2.5 rounded-lg bg-neutral-100 dark:bg-[#1e1e1e]">
                                  <div className="text-[11px] text-neutral-500 mb-0.5">Input</div>
                                  <div className="text-neutral-900 dark:text-neutral-100 break-all">
                                    {resItem.inputDisplay}
                                  </div>
                                </div>

                                {resItem.stdout && (
                                  <div className="p-2.5 rounded-lg bg-neutral-100 dark:bg-[#1e1e1e]">
                                    <div className="text-[11px] text-neutral-500 mb-0.5">Stdout</div>
                                    <div className="text-neutral-900 dark:text-neutral-100 whitespace-pre-wrap">
                                      {resItem.stdout}
                                    </div>
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div className="p-2.5 rounded-lg bg-neutral-100 dark:bg-[#1e1e1e]">
                                    <div className="text-[11px] text-neutral-500 mb-0.5">
                                      Your Output
                                    </div>
                                    <div
                                      className={
                                        resItem.passed ? 'text-[#00b8a3]' : 'text-[#ff375f]'
                                      }
                                    >
                                      {resItem.error || resItem.actualOutput}
                                    </div>
                                  </div>
                                  <div className="p-2.5 rounded-lg bg-neutral-100 dark:bg-[#1e1e1e]">
                                    <div className="text-[11px] text-neutral-500 mb-0.5">
                                      Expected
                                    </div>
                                    <div className="text-neutral-900 dark:text-neutral-100">
                                      {resItem.expectedOutput}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
