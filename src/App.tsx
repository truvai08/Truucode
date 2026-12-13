import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, X } from 'lucide-react';
import type {
  GitHubAuthStatus,
  GitHubConfig,
  ProblemFilterQuery,
  ProblemsListResponse,
  ProblemSummary,
  SubmissionRecord,
  UserProgress,
} from './shared/types.ts';
import { TopNav, type ActiveRoute } from './components/TopNav.tsx';
import { LeftSidebar } from './components/LeftSidebar.tsx';
import { ProblemsetPage } from './components/ProblemsetPage.tsx';
import { RightSidebar } from './components/RightSidebar.tsx';
import { WorkspacePage } from './components/WorkspacePage.tsx';
import { StudyPlansView } from './components/StudyPlansView.tsx';
import { SubmissionsView } from './components/SubmissionsView.tsx';
import { GitHubConnectorModal } from './components/GitHubConnectorModal.tsx';

const DEFAULT_GITHUB_CONFIG: GitHubConfig = {
  owner: '',
  repo: '',
  branch: 'main',
  layout: 'problem-folder',
  autoPush: true,
  includeReadme: true,
};

const DEFAULT_AUTH_STATUS: GitHubAuthStatus = {
  configured: false,
  connected: false,
  user: null,
  expectedCallbackUrl: '',
};

const DEFAULT_PROGRESS: UserProgress = {
  solvedSlugs: [],
  attemptedSlugs: [],
  favoriteSlugs: [],
  solvedDates: {},
  notes: {},
  codeDrafts: {},
  submissions: [],
  customLists: [{ id: 'to-review', name: 'To Review', slugs: [] }],
  likedSlugs: [],
  dislikedSlugs: [],
  githubConfig: { ...DEFAULT_GITHUB_CONFIG },
};

const DIFFICULTY_TOTALS = {
  Easy: 979,
  Medium: 2160,
  Hard: 999,
};

function getProblemSlugFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/problems\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('lc_theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('lc_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const [activeSlug, setActiveSlug] = useState<string | null>(() =>
    getProblemSlugFromPath(window.location.pathname)
  );
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('problems');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const [githubAuthStatus, setGithubAuthStatus] = useState<GitHubAuthStatus>(DEFAULT_AUTH_STATUS);

  const [progress, setProgress] = useState<UserProgress>(() => {
    try {
      const local = localStorage.getItem('lc_progress');
      return local ? { ...DEFAULT_PROGRESS, ...JSON.parse(local) } : DEFAULT_PROGRESS;
    } catch {
      return DEFAULT_PROGRESS;
    }
  });

  // Track difficulty lookup for solved problems
  const [slugDifficultyMap, setSlugDifficultyMap] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('lc_diff_map') || '{}');
    } catch {
      return {};
    }
  });

  const [filters, setFilters] = useState<ProblemFilterQuery>({
    search: '',
    category: 'All Topics',
    difficulty: 'All',
    status: 'All',
    tag: '',
    studyPlan: '',
    company: '',
    listId: '',
    sortBy: 'id',
    sortDir: 'asc',
    page: 1,
    pageSize: 50,
  });

  const [listData, setListData] = useState<ProblemsListResponse>({
    items: [],
    total: 4138,
    page: 1,
    pageSize: 50,
    totalPages: 83,
    categoryCounts: { 'All Topics': 4138 },
    topicCounts: [],
    companyCounts: [],
    studyPlans: [],
  });
  const [loadingList, setLoadingList] = useState(true);

  // Sync browser back/forward
  useEffect(() => {
    const onPop = () => {
      setActiveSlug(getProblemSlugFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Load server progress & GitHub OAuth status on mount
  const refreshGitHubAuth = useCallback(async () => {
    try {
      const r = await fetch('/api/auth/status');
      if (r.ok) {
        const status = (await r.json()) as GitHubAuthStatus;
        setGithubAuthStatus(status);
      }
      const p = await fetch('/api/progress');
      if (p.ok) {
        const serverProg = (await p.json()) as UserProgress;
        setProgress(serverProg);
        localStorage.setItem('lc_progress', JSON.stringify(serverProg));
      }
    } catch {
      // Ignore network errors
    }
  }, []);

  useEffect(() => {
    refreshGitHubAuth();
  }, [refreshGitHubAuth]);

  const persistProgress = useCallback((next: UserProgress) => {
    setProgress(next);
    localStorage.setItem('lc_progress', JSON.stringify(next));
    fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    }).catch(() => {});
  }, []);

  const handlePushSubmission = useCallback(async (sub: SubmissionRecord) => {
    try {
      const res = await fetch('/api/github/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: sub.slug,
          code: sub.code,
          langSlug: sub.language,
          runtimeMs: sub.runtimeMs,
          memoryMb: sub.memoryMb,
          submissionId: sub.id,
        }),
      });
      const data = (await res.json()) as { progress?: UserProgress; error?: string };
      if (data.progress) {
        setProgress(data.progress);
        localStorage.setItem('lc_progress', JSON.stringify(data.progress));
      }
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to push submission to GitHub' };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'GitHub push failed' };
    }
  }, []);

  // Fetch filtered problem catalog
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoadingList(true);
      const qs = new URLSearchParams();
      if (filters.search) qs.set('search', filters.search);
      if (filters.category) qs.set('category', filters.category);
      if (filters.difficulty) qs.set('difficulty', filters.difficulty);
      if (filters.status) qs.set('status', filters.status);
      if (filters.tag) qs.set('tag', filters.tag);
      if (filters.studyPlan) qs.set('studyPlan', filters.studyPlan);
      if (filters.company) qs.set('company', filters.company);
      if (filters.listId) qs.set('listId', filters.listId);
      if (filters.sortBy) qs.set('sortBy', filters.sortBy);
      if (filters.sortDir) qs.set('sortDir', filters.sortDir);
      qs.set('page', String(filters.page || 1));
      qs.set('pageSize', String(filters.pageSize || 50));

      fetch(`/api/problems?${qs.toString()}`)
        .then((r) => r.json())
        .then((data: ProblemsListResponse) => {
          if (!active) return;
          setListData(data);
          setLoadingList(false);
          // Cache difficulties of loaded items
          setSlugDifficultyMap((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const item of data.items) {
              if (next[item.slug] !== item.difficulty) {
                next[item.slug] = item.difficulty;
                changed = true;
              }
            }
            if (changed) {
              localStorage.setItem('lc_diff_map', JSON.stringify(next));
            }
            return changed ? next : prev;
          });
        })
        .catch(() => {
          if (active) setLoadingList(false);
        });
    }, 100);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters, progress.solvedSlugs.length, progress.attemptedSlugs.length, progress.favoriteSlugs.length]);

  const openProblem = useCallback((slugOrId: string) => {
    const clean = encodeURIComponent(slugOrId);
    window.history.pushState({}, '', `/problems/${clean}`);
    setActiveSlug(slugOrId);
    setMobileSidebarOpen(false);
  }, []);

  const backToProblemset = useCallback(() => {
    window.history.pushState({}, '', '/problemset/all-code-essentials/');
    setActiveSlug(null);
    setActiveRoute('problems');
  }, []);

  const handlePickRandom = useCallback(() => {
    const qs = new URLSearchParams();
    if (filters.category) qs.set('category', filters.category);
    if (filters.difficulty) qs.set('difficulty', filters.difficulty);
    if (filters.tag) qs.set('tag', filters.tag);
    if (filters.studyPlan) qs.set('studyPlan', filters.studyPlan);
    fetch(`/api/problems/random?${qs.toString()}`)
      .then((r) => r.json())
      .then((d: { problem?: ProblemSummary }) => {
        if (d.problem) openProblem(d.problem.slug);
      })
      .catch(() => {});
  }, [filters, openProblem]);

  const handleUpdateFilters = useCallback((patch: Partial<ProblemFilterQuery>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      search: '',
      category: 'All Topics',
      difficulty: 'All',
      status: 'All',
      tag: '',
      studyPlan: '',
      company: '',
      listId: '',
      page: 1,
    }));
  }, []);

  const handleToggleFavorite = useCallback(
    (slug: string) => {
      const exists = progress.favoriteSlugs.includes(slug);
      const nextFavs = exists
        ? progress.favoriteSlugs.filter((s) => s !== slug)
        : [...progress.favoriteSlugs, slug];
      persistProgress({ ...progress, favoriteSlugs: nextFavs });
    },
    [progress, persistProgress]
  );

  const handleCreateList = useCallback(
    (name: string) => {
      const id = `list-${Date.now()}`;
      persistProgress({
        ...progress,
        customLists: [...progress.customLists, { id, name, slugs: [] }],
      });
    },
    [progress, persistProgress]
  );

  const handleToggleProblemInList = useCallback(
    (listId: string, slug: string) => {
      const nextLists = progress.customLists.map((l) => {
        if (l.id !== listId) return l;
        const has = l.slugs.includes(slug);
        return {
          ...l,
          slugs: has ? l.slugs.filter((s) => s !== slug) : [...l.slugs, slug],
        };
      });
      persistProgress({ ...progress, customLists: nextLists });
    },
    [progress, persistProgress]
  );

  const handleSaveDraft = useCallback(
    (slug: string, langSlug: string, code: string) => {
      setProgress((prev) => {
        const next: UserProgress = {
          ...prev,
          codeDrafts: {
            ...prev.codeDrafts,
            [slug]: {
              ...(prev.codeDrafts[slug] || {}),
              [langSlug]: code,
            },
          },
        };
        localStorage.setItem('lc_progress', JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const handleSaveNote = useCallback(
    (slug: string, note: string) => {
      const next: UserProgress = {
        ...progress,
        notes: { ...progress.notes, [slug]: note },
      };
      persistProgress(next);
    },
    [progress, persistProgress]
  );

  const handleToggleVote = useCallback(
    (slug: string, kind: 'like' | 'dislike') => {
      const liked = progress.likedSlugs.includes(slug);
      const disliked = progress.dislikedSlugs.includes(slug);
      let nextLiked = [...progress.likedSlugs];
      let nextDisliked = [...progress.dislikedSlugs];
      if (kind === 'like') {
        nextLiked = liked ? nextLiked.filter((s) => s !== slug) : [...nextLiked, slug];
        nextDisliked = nextDisliked.filter((s) => s !== slug);
      } else {
        nextDisliked = disliked ? nextDisliked.filter((s) => s !== slug) : [...nextDisliked, slug];
        nextLiked = nextLiked.filter((s) => s !== slug);
      }
      persistProgress({ ...progress, likedSlugs: nextLiked, dislikedSlugs: nextDisliked });
    },
    [progress, persistProgress]
  );

  const solvedSet = useMemo(() => new Set(progress.solvedSlugs), [progress.solvedSlugs]);
  const attemptedSet = useMemo(() => new Set(progress.attemptedSlugs), [progress.attemptedSlugs]);
  const favoriteSet = useMemo(() => new Set(progress.favoriteSlugs), [progress.favoriteSlugs]);

  const solvedByDifficulty = useMemo(() => {
    const counts = { Easy: 0, Medium: 0, Hard: 0 };
    for (const slug of progress.solvedSlugs) {
      const diff = slugDifficultyMap[slug];
      if (diff === 'Easy') counts.Easy++;
      else if (diff === 'Medium') counts.Medium++;
      else if (diff === 'Hard') counts.Hard++;
    }
    return counts;
  }, [progress.solvedSlugs, slugDifficultyMap]);

  const streakDays = useMemo(() => {
    let streak = 0;
    const cursor = new Date();
    while (true) {
      const key = cursor.toISOString().slice(0, 10);
      if ((progress.solvedDates[key] || []).length > 0) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }, [progress.solvedDates]);

  if (activeSlug) {
    return (
      <>
        <WorkspacePage
          slug={activeSlug}
          progress={progress}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onBackToList={backToProblemset}
          onOpenProblem={openProblem}
          onPickRandom={handlePickRandom}
          onSaveDraft={handleSaveDraft}
          onSaveNote={handleSaveNote}
          onToggleFavorite={handleToggleFavorite}
          onToggleVote={handleToggleVote}
          onExecutionComplete={(updated) => {
            if (updated) {
              setProgress(updated);
              localStorage.setItem('lc_progress', JSON.stringify(updated));
            }
          }}
          githubAuthStatus={githubAuthStatus}
          onOpenGitHubModal={() => setGithubModalOpen(true)}
        />
        <GitHubConnectorModal
          open={githubModalOpen}
          onClose={() => setGithubModalOpen(false)}
          authStatus={githubAuthStatus}
          config={progress.githubConfig || DEFAULT_GITHUB_CONFIG}
          onRefreshAuth={refreshGitHubAuth}
          onProgressUpdated={(updated) => {
            setProgress(updated);
            localStorage.setItem('lc_progress', JSON.stringify(updated));
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f8fa] dark:bg-[#1a1a1a] text-neutral-900 dark:text-[#eff1f6]">
      <TopNav
        activeRoute={activeRoute}
        onNavigate={(route) => {
          setActiveRoute(route);
          if (route === 'lists') {
            setActiveRoute('problems');
            handleUpdateFilters({
              listId: progress.favoriteSlugs.length > 0 ? 'favorites' : progress.customLists[0]?.id || 'favorites',
              studyPlan: '',
              page: 1,
            });
          }
        }}
        solvedCount={progress.solvedSlugs.length}
        totalCount={listData.categoryCounts['All Topics'] || 4138}
        streakDays={streakDays}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onPickRandom={handlePickRandom}
        githubConnected={githubAuthStatus.connected}
        githubUsername={githubAuthStatus.user?.login}
        githubRepoLabel={
          progress.githubConfig?.owner && progress.githubConfig?.repo
            ? progress.githubConfig.repo
            : undefined
        }
        onOpenGitHubModal={() => setGithubModalOpen(true)}
      />

      {activeRoute === 'study-plans' ? (
        <StudyPlansView
          studyPlans={listData.studyPlans}
          onSelectPlan={(planId) => {
            setActiveRoute('problems');
            handleUpdateFilters({ studyPlan: planId, listId: '', page: 1 });
          }}
        />
      ) : activeRoute === 'submissions' ? (
        <SubmissionsView
          submissions={progress.submissions}
          onOpenProblem={openProblem}
          githubConnected={githubAuthStatus.connected}
          githubConfig={progress.githubConfig}
          onOpenGitHubModal={() => setGithubModalOpen(true)}
          onPushSubmission={handlePushSubmission}
        />
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-5">
          {/* Mobile Navigation & Filter Drawer Trigger */}
          <div className="lg:hidden flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] text-xs font-medium"
            >
              <Menu className="w-4 h-4" />
              Library & Study Plans
            </button>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setActiveRoute('study-plans')}
                className="text-neutral-600 dark:text-neutral-300 hover:text-[#ffa116]"
              >
                Study Plans
              </button>
              <span className="text-neutral-400">·</span>
              <button
                type="button"
                onClick={() => setActiveRoute('submissions')}
                className="text-neutral-600 dark:text-neutral-300 hover:text-[#ffa116]"
              >
                Submissions
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileSidebarOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-black/50"
                onClick={() => setMobileSidebarOpen(false)}
              />
              <div className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-[#1f1f1f] p-4 overflow-y-auto shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-bold">Library & Lists</span>
                  <button
                    type="button"
                    onClick={() => setMobileSidebarOpen(false)}
                    aria-label="Close sidebar"
                    className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-[#2e2e2e]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <LeftSidebar
                  totalProblems={listData.categoryCounts['All Topics'] || 4138}
                  solvedCount={progress.solvedSlugs.length}
                  favoriteCount={progress.favoriteSlugs.length}
                  activeStudyPlan={filters.studyPlan || ''}
                  activeListId={filters.listId || ''}
                  activeStatus={filters.status || 'All'}
                  studyPlans={listData.studyPlans}
                  customLists={progress.customLists}
                  onSelectLibraryAll={() => {
                    handleResetFilters();
                    setMobileSidebarOpen(false);
                  }}
                  onSelectStatusFilter={(status) => {
                    handleUpdateFilters({ status, studyPlan: '', listId: '', page: 1 });
                    setMobileSidebarOpen(false);
                  }}
                  onSelectStudyPlan={(planId) => {
                    handleUpdateFilters({ studyPlan: planId, listId: '', page: 1 });
                    setMobileSidebarOpen(false);
                  }}
                  onSelectList={(listId) => {
                    handleUpdateFilters({ listId, studyPlan: '', page: 1 });
                    setMobileSidebarOpen(false);
                  }}
                  onCreateList={handleCreateList}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row items-start gap-6">
            {/* Left Sidebar (Desktop) */}
            <div className="hidden lg:block shrink-0">
              <LeftSidebar
                totalProblems={listData.categoryCounts['All Topics'] || 4138}
                solvedCount={progress.solvedSlugs.length}
                favoriteCount={progress.favoriteSlugs.length}
                activeStudyPlan={filters.studyPlan || ''}
                activeListId={filters.listId || ''}
                activeStatus={filters.status || 'All'}
                studyPlans={listData.studyPlans}
                customLists={progress.customLists}
                onSelectLibraryAll={handleResetFilters}
                onSelectStatusFilter={(status) =>
                  handleUpdateFilters({ status, studyPlan: '', listId: '', page: 1 })
                }
                onSelectStudyPlan={(planId) =>
                  handleUpdateFilters({ studyPlan: planId, listId: '', page: 1 })
                }
                onSelectList={(listId) =>
                  handleUpdateFilters({ listId, studyPlan: '', page: 1 })
                }
                onCreateList={handleCreateList}
              />
            </div>

            {/* Center Problemset Table */}
            <ProblemsetPage
              problems={listData.items}
              total={listData.total}
              page={listData.page}
              pageSize={listData.pageSize}
              totalPages={listData.totalPages}
              loading={loadingList}
              filters={filters}
              categoryCounts={listData.categoryCounts}
              topicCounts={listData.topicCounts}
              studyPlans={listData.studyPlans}
              solvedSlugs={solvedSet}
              attemptedSlugs={attemptedSet}
              favoriteSlugs={favoriteSet}
              customLists={progress.customLists}
              onUpdateFilters={handleUpdateFilters}
              onResetFilters={handleResetFilters}
              onOpenProblem={openProblem}
              onPickRandom={handlePickRandom}
              onToggleFavorite={handleToggleFavorite}
              onToggleProblemInList={handleToggleProblemInList}
            />

            {/* Right Sidebar */}
            <RightSidebar
              totalProblems={listData.categoryCounts['All Topics'] || 4138}
              solvedSlugs={solvedSet}
              solvedDates={progress.solvedDates}
              difficultyTotals={DIFFICULTY_TOTALS}
              solvedByDifficulty={solvedByDifficulty}
              companyCounts={listData.companyCounts}
              activeCompany={filters.company || ''}
              onSelectCompany={(company) =>
                handleUpdateFilters({ company, page: 1 })
              }
              onOpenProblem={openProblem}
            />
          </div>
        </main>
      )}

      <GitHubConnectorModal
        open={githubModalOpen}
        onClose={() => setGithubModalOpen(false)}
        authStatus={githubAuthStatus}
        config={progress.githubConfig || DEFAULT_GITHUB_CONFIG}
        onRefreshAuth={refreshGitHubAuth}
        onProgressUpdated={(updated) => {
          setProgress(updated);
          localStorage.setItem('lc_progress', JSON.stringify(updated));
        }}
      />
    </div>
  );
}
