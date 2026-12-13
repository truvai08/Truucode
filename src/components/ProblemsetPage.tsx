import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleDot,
  Database,
  FileText,
  FolderPlus,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Star,
  Terminal,
} from 'lucide-react';
import type {
  CustomList,
  ProblemFilterQuery,
  ProblemSummary,
  StudyPlanMeta,
} from '../shared/types.ts';

interface ProblemsetPageProps {
  problems: ProblemSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  loading: boolean;
  filters: ProblemFilterQuery;
  categoryCounts: Record<string, number>;
  topicCounts: Array<{ name: string; count: number }>;
  studyPlans: StudyPlanMeta[];
  solvedSlugs: Set<string>;
  attemptedSlugs: Set<string>;
  favoriteSlugs: Set<string>;
  customLists: CustomList[];
  onUpdateFilters: (patch: Partial<ProblemFilterQuery>) => void;
  onResetFilters: () => void;
  onOpenProblem: (slug: string) => void;
  onPickRandom: () => void;
  onToggleFavorite: (slug: string) => void;
  onToggleProblemInList: (listId: string, slug: string) => void;
}

const CATEGORIES = [
  'All Topics',
  'Algorithms',
  'Database',
  'JavaScript',
  'pandas',
  'Concurrency',
  'Shell',
];

export function ProblemsetPage({
  problems,
  total,
  page,
  pageSize,
  totalPages,
  loading,
  filters,
  categoryCounts,
  topicCounts,
  studyPlans,
  solvedSlugs,
  attemptedSlugs,
  favoriteSlugs,
  customLists,
  onUpdateFilters,
  onResetFilters,
  onOpenProblem,
  onPickRandom,
  onToggleFavorite,
  onToggleProblemInList,
}: ProblemsetPageProps) {
  const [topicsExpanded, setTopicsExpanded] = useState(false);
  const [topicSearch, setTopicSearch] = useState('');
  const [jumpPageInput, setJumpPageInput] = useState('');
  const [openListMenuSlug, setOpenListMenuSlug] = useState<string | null>(null);

  const featuredPlans = studyPlans.slice(0, 3);

  const visibleTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    const list = q
      ? topicCounts.filter((t) => t.name.toLowerCase().includes(q))
      : topicCounts;
    return topicsExpanded ? list : list.slice(0, 10);
  }, [topicCounts, topicSearch, topicsExpanded]);

  const hasActiveFilters = Boolean(
    filters.search ||
      (filters.category && filters.category !== 'All Topics') ||
      (filters.difficulty && filters.difficulty !== 'All') ||
      (filters.status && filters.status !== 'All') ||
      filters.tag ||
      filters.studyPlan ||
      filters.company ||
      filters.listId
  );

  const activeBannerTitle = useMemo(() => {
    if (filters.studyPlan) {
      return studyPlans.find((s) => s.id === filters.studyPlan)?.title || 'Study Plan';
    }
    if (filters.listId === 'favorites') return 'Favorites';
    if (filters.listId) {
      return customLists.find((l) => l.id === filters.listId)?.name || 'Custom List';
    }
    if (filters.company) return `${filters.company} Tagged Questions`;
    return null;
  }, [filters.studyPlan, filters.listId, filters.company, studyPlans, customLists]);

  const pageNumbers = useMemo(() => {
    const nums: Array<number | 'ellipsis'> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) nums.push(i);
      return nums;
    }
    nums.push(1);
    if (page > 3) nums.push('ellipsis');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let i = start; i <= end; i++) nums.push(i);
    if (page < totalPages - 2) nums.push('ellipsis');
    nums.push(totalPages);
    return nums;
  }, [page, totalPages]);

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(jumpPageInput);
    if (Number.isInteger(target) && target >= 1 && target <= totalPages) {
      onUpdateFilters({ page: target });
      setJumpPageInput('');
    }
  };

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(total, page * pageSize);

  return (
    <div className="w-full flex-1 min-w-0 flex flex-col gap-4">
      {/* Top Study Plan Highlight Cards (Matches LeetCode Study Plan Strip) */}
      <section aria-label="Featured Study Plans" className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {featuredPlans.map((plan) => {
          const isActive = filters.studyPlan === plan.id;
          const IconComp =
            plan.id === 'sql-50'
              ? Database
              : plan.id === 'leetcode-75'
                ? Terminal
                : BookOpen;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() =>
                onUpdateFilters({
                  studyPlan: isActive ? '' : plan.id,
                  listId: '',
                  page: 1,
                })
              }
              className={`group rounded-xl border p-3.5 text-left transition-colors flex items-center gap-3.5 ${
                isActive
                  ? 'border-[#ffa116] bg-[#ffa116]/10 dark:bg-[#ffa116]/10'
                  : 'border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] hover:border-neutral-300 dark:hover:border-[#464646]'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                  plan.accent === 'emerald'
                    ? 'bg-[#00b8a3]/15 text-[#00b8a3]'
                    : plan.accent === 'sky'
                      ? 'bg-sky-500/15 text-sky-400'
                      : 'bg-[#ffa116]/15 text-[#ffa116]'
                }`}
              >
                <IconComp className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                    {plan.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 shrink-0">
                    {plan.totalCount}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                  {plan.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Active Context Banner (when filtering by Study Plan / List / Company) */}
      {activeBannerTitle && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-[#ffa116]/40 bg-[#ffa116]/10 text-sm">
          <div className="flex items-center gap-2 text-neutral-900 dark:text-white font-medium">
            <span>Showing:</span>
            <span className="font-semibold text-[#d97706] dark:text-[#ffa116]">
              {activeBannerTitle}
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              ({total} problems)
            </span>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white underline"
          >
            Back to All 4,138
          </button>
        </div>
      )}

      {/* Topic Tags Row + Expandable Drawer */}
      <section aria-label="Topic tags" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleTopics.map((topic) => {
            const active = filters.tag === topic.name;
            return (
              <button
                key={topic.name}
                type="button"
                onClick={() =>
                  onUpdateFilters({ tag: active ? '' : topic.name, page: 1 })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ffa116] text-neutral-950 font-semibold'
                    : 'bg-white dark:bg-[#282828] border border-neutral-200 dark:border-[#333333] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#333333]'
                }`}
              >
                <span>{topic.name}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-neutral-900' : 'text-neutral-400 dark:text-neutral-500'
                  }`}
                >
                  {topic.count}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setTopicsExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white bg-neutral-100 dark:bg-[#262626] transition-colors whitespace-nowrap"
          >
            {topicsExpanded ? (
              <>
                Collapse <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Expand ({topicCounts.length}) <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>

        {topicsExpanded && (
          <div className="flex items-center gap-2 pt-1">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
                placeholder="Filter 175 topic tags..."
                aria-label="Filter topic tags"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-900 dark:text-white focus:outline-none focus:border-[#ffa116]"
              />
            </div>
            {filters.tag && (
              <button
                type="button"
                onClick={() => onUpdateFilters({ tag: '', page: 1 })}
                className="text-xs text-[#ffa116] hover:underline"
              >
                Clear tag ({filters.tag})
              </button>
            )}
          </div>
        )}
      </section>

      {/* Category Segmented Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const count = categoryCounts[cat] ?? 0;
          const active = (filters.category || 'All Topics') === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onUpdateFilters({ category: cat, page: 1 })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold'
                  : 'bg-white dark:bg-[#282828] border border-neutral-200 dark:border-[#333333] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#333333]'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  active
                    ? 'text-neutral-300 dark:text-neutral-600'
                    : 'text-neutral-400 dark:text-neutral-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Controls Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search || ''}
            onChange={(e) => onUpdateFilters({ search: e.target.value, page: 1 })}
            placeholder="Search questions..."
            aria-label="Search questions"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#ffa116]"
          />
        </div>

        <select
          aria-label="Filter by difficulty"
          value={filters.difficulty || 'All'}
          onChange={(e) => onUpdateFilters({ difficulty: e.target.value, page: 1 })}
          className="px-2.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#ffa116]"
        >
          <option value="All">Difficulty: All</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status || 'All'}
          onChange={(e) => onUpdateFilters({ status: e.target.value, page: 1 })}
          className="px-2.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#ffa116]"
        >
          <option value="All">Status: All</option>
          <option value="Todo">Todo</option>
          <option value="Solved">Solved</option>
          <option value="Attempted">Attempted</option>
        </select>

        <div className="flex items-center gap-1">
          <select
            aria-label="Sort problems by"
            value={filters.sortBy || 'id'}
            onChange={(e) =>
              onUpdateFilters({
                sortBy: e.target.value as ProblemFilterQuery['sortBy'],
                page: 1,
              })
            }
            className="px-2.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#ffa116]"
          >
            <option value="id">Sort: # ID</option>
            <option value="acRate">Sort: Acceptance</option>
            <option value="difficulty">Sort: Difficulty</option>
            <option value="likes">Sort: Likes</option>
            <option value="frequency">Sort: Frequency</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onUpdateFilters({
                sortDir: filters.sortDir === 'desc' ? 'asc' : 'desc',
                page: 1,
              })
            }
            aria-label={`Sort direction: ${filters.sortDir === 'desc' ? 'Descending' : 'Ascending'}`}
            className="p-2 rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#333333]"
          >
            <ArrowDownUp className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onPickRandom}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#282828] text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-[#ffa116] hover:text-[#ffa116] transition-colors whitespace-nowrap"
        >
          <Shuffle className="w-3.5 h-3.5 text-[#00b8a3]" />
          Random
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        )}
      </div>

      {/* Problem List Table */}
      <div className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] overflow-visible">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-[#333333] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <th className="py-2.5 pl-3.5 pr-2 w-14">Status</th>
                <th className="py-2.5 px-2">Title</th>
                <th className="py-2.5 px-1.5 w-16 text-center hidden sm:table-cell">Solution</th>
                <th className="py-2.5 px-2 w-22 text-right hidden sm:table-cell">Acceptance</th>
                <th className="py-2.5 px-2 w-18 text-center">Difficulty</th>
                <th className="py-2.5 px-2 w-20 text-center hidden md:table-cell">Frequency</th>
                <th className="py-2.5 pl-1.5 pr-3.5 w-16 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="text-[13.5px]">
              {loading && problems.length === 0 ? (
                Array.from({ length: 12 }).map((_, i) => (
                  <tr
                    key={`skel-${i}`}
                    className="h-[44px] border-b border-neutral-100 dark:border-[#303030]"
                  >
                    <td colSpan={7} className="px-4">
                      <div className="h-4 rounded bg-neutral-200 dark:bg-[#363636] animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : problems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 px-4 text-center">
                    <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                      <SlidersHorizontal className="w-8 h-8 text-neutral-400" />
                      <p className="text-sm font-medium text-neutral-900 dark:text-white">
                        No problems match your active filters
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Try clearing a topic tag, difficulty filter, or search query to browse all 4,138 unlocked problems.
                      </p>
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="mt-2 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#ffa116] text-neutral-950 hover:bg-[#f0940b]"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                problems.map((p, idx) => {
                  const isSolved = solvedSlugs.has(p.slug);
                  const isAttempted = !isSolved && attemptedSlugs.has(p.slug);
                  const isFav = favoriteSlugs.has(p.slug);

                  const diffTextClass =
                    p.difficulty === 'Easy'
                      ? 'text-[#00b8a3]'
                      : p.difficulty === 'Medium'
                        ? 'text-[#ffc01e]'
                        : 'text-[#ff375f]';

                  return (
                    <tr
                      key={p.slug}
                      className={`h-[44px] border-b border-neutral-100 dark:border-[#2f2f2f] last:border-b-0 transition-colors hover:bg-neutral-50 dark:hover:bg-[#303030] ${
                        idx % 2 === 1 ? 'bg-neutral-50/50 dark:bg-[#242424]/70' : ''
                      }`}
                    >
                      {/* Status */}
                      <td className="pl-3.5 pr-1.5">
                        {isSolved ? (
                          <CheckCircle2
                            className="w-4 h-4 text-[#00b8a3]"
                            aria-label="Solved"
                          />
                        ) : isAttempted ? (
                          <CircleDot
                            className="w-4 h-4 text-[#ffc01e]"
                            aria-label="Attempted"
                          />
                        ) : (
                          <Circle
                            className="w-4 h-4 text-neutral-300 dark:text-neutral-600"
                            aria-label="Todo"
                          />
                        )}
                      </td>

                      {/* Title */}
                      <td className="px-2">
                        <button
                          type="button"
                          onClick={() => onOpenProblem(p.slug)}
                          className="text-left font-medium text-neutral-900 dark:text-[#eff1f6] hover:text-[#ffa116] dark:hover:text-[#ffa116] transition-colors truncate block w-full"
                        >
                          <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400 mr-1.5">
                            {p.frontendId}.
                          </span>
                          <span>{p.title}</span>
                        </button>
                      </td>

                      {/* Solution / Editorial */}
                      <td className="px-1.5 text-center hidden sm:table-cell">
                        <button
                          type="button"
                          onClick={() => onOpenProblem(p.slug)}
                          title={p.hasSolution ? 'Editorial available' : 'Study notes & template'}
                          aria-label={`View editorial for ${p.title}`}
                          className="inline-flex items-center justify-center p-1 rounded text-sky-500 hover:bg-sky-500/10"
                        >
                          <FileText
                            className={`w-4 h-4 ${
                              p.hasSolution ? 'text-sky-500' : 'text-neutral-400 dark:text-neutral-600'
                            }`}
                          />
                        </button>
                      </td>

                      {/* Acceptance */}
                      <td className="px-2 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300 text-xs hidden sm:table-cell">
                        {p.acRate.toFixed(1)}%
                      </td>

                      {/* Difficulty */}
                      <td className={`px-2 text-center text-xs font-medium ${diffTextClass}`}>
                        {p.difficulty === 'Medium' ? 'Med.' : p.difficulty}
                      </td>

                      {/* Frequency (Unlocked Free!) */}
                      <td className="px-2 hidden md:table-cell">
                        <div
                          className="flex items-end justify-center gap-[2px] h-3.5"
                          title={`Frequency ${p.frequency}/5 (Unlocked)`}
                        >
                          {[1, 2, 3, 4, 5].map((bar) => (
                            <span
                              key={bar}
                              style={{ height: `${bar * 2 + 3}px` }}
                              className={`w-[3px] rounded-xs ${
                                bar <= p.frequency
                                  ? 'bg-[#ffa116]'
                                  : 'bg-neutral-200 dark:bg-[#3d3d3d]'
                              }`}
                            />
                          ))}
                        </div>
                      </td>

                      {/* Save / Favorite */}
                      <td className="pl-1.5 pr-3.5 text-right relative">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(p.slug)}
                            aria-label={
                              isFav ? `Remove ${p.title} from favorites` : `Favorite ${p.title}`
                            }
                            className="p-1 rounded hover:bg-neutral-200/70 dark:hover:bg-[#3d3d3d] transition-colors"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isFav
                                  ? 'fill-[#ffc01e] text-[#ffc01e]'
                                  : 'text-neutral-400 dark:text-neutral-500'
                              }`}
                            />
                          </button>

                          {customLists.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenListMenuSlug((cur) => (cur === p.slug ? null : p.slug))
                              }
                              aria-label={`Add ${p.title} to list`}
                              className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-[#3d3d3d] transition-colors"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {openListMenuSlug === p.slug && (
                          <div className="absolute right-4 top-9 z-20 w-44 rounded-lg border border-neutral-200 dark:border-[#3e3e3e] bg-white dark:bg-[#282828] shadow-lg p-1.5 text-left">
                            <div className="px-2 py-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                              Save to List
                            </div>
                            {customLists.map((list) => {
                              const inList = list.slugs.includes(p.slug);
                              return (
                                <button
                                  key={list.id}
                                  type="button"
                                  onClick={() => {
                                    onToggleProblemInList(list.id, p.slug);
                                    setOpenListMenuSlug(null);
                                  }}
                                  className="w-full flex items-center justify-between px-2 py-1.5 rounded text-xs text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#363636]"
                                >
                                  <span className="truncate">{list.name}</span>
                                  {inList && <CheckCircle2 className="w-3.5 h-3.5 text-[#00b8a3] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="border-t border-neutral-200 dark:border-[#333333] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
            <span>
              {rangeStart}–{rangeEnd} of {total.toLocaleString()}
            </span>
            <select
              aria-label="Problems per page"
              value={pageSize}
              onChange={(e) =>
                onUpdateFilters({ pageSize: Number(e.target.value), page: 1 })
              }
              className="px-2 py-1 rounded border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1f1f1f] text-neutral-700 dark:text-neutral-200 focus:outline-none"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onUpdateFilters({ page: page - 1 })}
              aria-label="Previous page"
              className="p-1.5 rounded-md border border-neutral-200 dark:border-[#383838] text-neutral-600 dark:text-neutral-300 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-[#363636]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`el-${idx}`} className="px-1.5 text-neutral-400">
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onUpdateFilters({ page: item })}
                  className={`min-w-[30px] h-[30px] px-2 rounded-md font-mono tabular-nums transition-colors ${
                    item === page
                      ? 'bg-[#ffa116] text-neutral-950 font-semibold'
                      : 'border border-neutral-200 dark:border-[#383838] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#363636]'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onUpdateFilters({ page: page + 1 })}
              aria-label="Next page"
              className="p-1.5 rounded-md border border-neutral-200 dark:border-[#383838] text-neutral-600 dark:text-neutral-300 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-[#363636]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <form onSubmit={handleJumpPage} className="flex items-center gap-1 ml-2">
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpPageInput}
                onChange={(e) => setJumpPageInput(e.target.value)}
                placeholder="Page"
                aria-label="Jump to page number"
                className="w-16 px-2 py-1 rounded-md border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1f1f1f] text-neutral-800 dark:text-neutral-200 font-mono tabular-nums focus:outline-none focus:border-[#ffa116]"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-[#383838] hover:bg-neutral-100 dark:hover:bg-[#363636] text-neutral-700 dark:text-neutral-200"
              >
                Go
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
