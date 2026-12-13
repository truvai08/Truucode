import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Search, TrendingUp } from 'lucide-react';
import type { ProblemSummary } from '../shared/types.ts';

interface RightSidebarProps {
  totalProblems: number;
  solvedSlugs: Set<string>;
  solvedDates: Record<string, string[]>;
  difficultyTotals: { Easy: number; Medium: number; Hard: number };
  solvedByDifficulty: { Easy: number; Medium: number; Hard: number };
  companyCounts: Array<{ name: string; count: number }>;
  activeCompany: string;
  onSelectCompany: (company: string) => void;
  onOpenProblem: (slug: string) => void;
}

export function RightSidebar({
  totalProblems,
  solvedSlugs,
  solvedDates,
  difficultyTotals,
  solvedByDifficulty,
  companyCounts,
  activeCompany,
  onSelectCompany,
  onOpenProblem,
}: RightSidebarProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [dailyProblem, setDailyProblem] = useState<ProblemSummary | null>(null);
  const [companyQuery, setCompanyQuery] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/problems/daily?date=${encodeURIComponent(selectedDate)}`)
      .then((r) => r.json())
      .then((d: { problem?: ProblemSummary }) => {
        if (active && d.problem) setDailyProblem(d.problem);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ day: number | null; dateStr: string }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, dateStr: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [viewMonth]);

  const monthLabel = viewMonth.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  const filteredCompanies = useMemo(() => {
    const q = companyQuery.trim().toLowerCase();
    if (!q) return companyCounts;
    return companyCounts.filter((c) => c.name.toLowerCase().includes(q));
  }, [companyCounts, companyQuery]);

  const solvedTotal = solvedSlugs.size;
  const pct = totalProblems > 0 ? Math.min(100, (solvedTotal / totalProblems) * 100) : 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const diffColor =
    dailyProblem?.difficulty === 'Easy'
      ? 'text-[#00b8a3]'
      : dailyProblem?.difficulty === 'Medium'
        ? 'text-[#ffc01e]'
        : 'text-[#ff375f]';

  return (
    <aside className="w-full xl:w-[296px] shrink-0 flex flex-col gap-4">
      {/* Daily Coding Challenge Calendar */}
      <section className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#ffa116]" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Daily Challenge
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() =>
                setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
              }
              className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-[#363636] text-neutral-500"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300 min-w-[68px] text-center">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() =>
                setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
              }
              className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-[#363636] text-neutral-500"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-neutral-400 mb-1">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={`${d}-${i}`} className="py-1 font-medium">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-mono tabular-nums">
          {calendarCells.map((cell) => {
            if (!cell.day) {
              return <div key={cell.dateStr} className="h-7" />;
            }
            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === selectedDate;
            const hasSolved = (solvedDates[cell.dateStr] || []).length > 0;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDate(cell.dateStr)}
                className={`h-7 rounded-md flex items-center justify-center transition-colors ${
                  isSelected
                    ? 'bg-[#ffa116] text-neutral-950 font-semibold'
                    : hasSolved
                      ? 'bg-[#00b8a3]/20 text-[#00b8a3] font-semibold'
                      : isToday
                        ? 'ring-1 ring-[#ffa116] text-[#ffa116]'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#363636]'
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        {dailyProblem && (
          <div className="mt-3 pt-3 border-t border-neutral-200 dark:border-[#333333] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {selectedDate === todayStr ? "Today's Challenge" : `Challenge · ${selectedDate}`}
              </div>
              <button
                type="button"
                onClick={() => onOpenProblem(dailyProblem.slug)}
                className="text-xs font-semibold text-neutral-900 dark:text-white hover:text-[#ffa116] truncate block max-w-[190px] text-left"
              >
                {dailyProblem.frontendId}. {dailyProblem.title}
              </button>
              <span className={`text-[11px] font-medium ${diffColor}`}>
                {dailyProblem.difficulty}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenProblem(dailyProblem.slug)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-[#383838] text-white hover:bg-[#ffa116] hover:text-neutral-950 transition-colors whitespace-nowrap shrink-0"
            >
              Solve
            </button>
          </div>
        )}
      </section>

      {/* Progress Donut Card */}
      <section className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
            Session Progress
          </h2>
          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {pct.toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                strokeWidth="7"
                fill="none"
                className="stroke-neutral-200 dark:stroke-[#383838]"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                strokeWidth="7"
                fill="none"
                stroke="#ffa116"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white leading-tight">
                {solvedTotal}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                /{totalProblems}
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col gap-2.5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-[#00b8a3]">Easy</span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {solvedByDifficulty.Easy}/{difficultyTotals.Easy}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-[#383838] overflow-hidden">
                <div
                  className="h-full bg-[#00b8a3] rounded-full transition-all"
                  style={{
                    width: `${difficultyTotals.Easy ? (solvedByDifficulty.Easy / difficultyTotals.Easy) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-[#ffc01e]">Medium</span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {solvedByDifficulty.Medium}/{difficultyTotals.Medium}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-[#383838] overflow-hidden">
                <div
                  className="h-full bg-[#ffc01e] rounded-full transition-all"
                  style={{
                    width: `${difficultyTotals.Medium ? (solvedByDifficulty.Medium / difficultyTotals.Medium) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-[#ff375f]">Hard</span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {solvedByDifficulty.Hard}/{difficultyTotals.Hard}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-[#383838] overflow-hidden">
                <div
                  className="h-full bg-[#ff375f] rounded-full transition-all"
                  style={{
                    width: `${difficultyTotals.Hard ? (solvedByDifficulty.Hard / difficultyTotals.Hard) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trending Companies Card (Unlocked Free) */}
      <section className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#ffa116]" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Trending Companies
            </h2>
          </div>
          {activeCompany && (
            <button
              type="button"
              onClick={() => onSelectCompany('')}
              className="text-xs text-[#ffa116] hover:underline"
            >
              Clear
            </button>
          )}
        </div>

        <div className="relative mb-3">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={companyQuery}
            onChange={(e) => setCompanyQuery(e.target.value)}
            placeholder="Search companies..."
            aria-label="Search companies"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#383838] bg-neutral-50 dark:bg-[#1f1f1f] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#ffa116]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filteredCompanies.map((comp) => {
            const isSelected = activeCompany === comp.name;
            return (
              <button
                key={comp.name}
                type="button"
                onClick={() => onSelectCompany(isSelected ? '' : comp.name)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#ffa116] text-neutral-950'
                    : 'bg-neutral-100 dark:bg-[#333333] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-[#3f3f3f]'
                }`}
              >
                <span>{comp.name}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isSelected ? 'text-neutral-900' : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {comp.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
