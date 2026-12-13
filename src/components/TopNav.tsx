import { Flame, Github, Moon, Shuffle, Sun } from 'lucide-react';

export type ActiveRoute = 'problems' | 'study-plans' | 'lists' | 'submissions';

interface TopNavProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  solvedCount: number;
  totalCount: number;
  streakDays: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onPickRandom: () => void;
  githubConnected: boolean;
  githubUsername?: string | null;
  githubRepoLabel?: string;
  onOpenGitHubModal: () => void;
}

export function TopNav({
  activeRoute,
  onNavigate,
  solvedCount,
  totalCount,
  streakDays,
  isDark,
  onToggleTheme,
  onPickRandom,
  githubConnected,
  githubUsername,
  githubRepoLabel,
  onOpenGitHubModal,
}: TopNavProps) {
  const navItems: Array<{ id: ActiveRoute; label: string }> = [
    { id: 'problems', label: 'Problems' },
    { id: 'study-plans', label: 'Study Plans' },
    { id: 'lists', label: 'My Lists' },
    { id: 'submissions', label: 'Submissions' },
  ];

  const githubBadgeText =
    githubConnected && githubUsername
      ? `@${githubUsername}`
      : githubRepoLabel
        ? githubRepoLabel
        : 'GitHub Sync';

  return (
    <header className="sticky top-0 z-30 h-[52px] border-b border-neutral-200 dark:border-[#2c2c2c] bg-white dark:bg-[#282828] px-4 lg:px-6 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('problems')}
        className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffa116] rounded-md"
      >
        <img
          src="/favicon.ico"
          alt="TruuCode logo"
          width={24}
          height={24}
          className="w-6 h-6 rounded-md object-cover shrink-0"
        />
        <span className="text-[15px] font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
          TruuCode
        </span>
      </button>

      {/* Zone 2: Concise single-line navigation links */}
      <nav aria-label="Primary" className="hidden md:flex items-center gap-6 h-full">
        {navItems.map((item) => {
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative h-full px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffa116] ${
                isActive
                  ? 'text-neutral-900 dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#ffa116] rounded-t" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Action & Study Metrics */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden lg:flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-300 font-mono tabular-nums whitespace-nowrap">
          <span title="Solved problems">
            {solvedCount}/{totalCount.toLocaleString()} Solved
          </span>
          <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">·</span>
          <span className="inline-flex items-center gap-1" title="Daily study streak">
            <Flame className={`w-3.5 h-3.5 ${streakDays > 0 ? 'text-[#ffa116]' : 'text-neutral-400'}`} />
            {streakDays}d
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenGitHubModal}
          aria-label="Open GitHub Connector"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffa116] ${
            githubConnected || githubRepoLabel
              ? 'border-[#00b8a3]/50 bg-[#00b8a3]/10 text-[#00b8a3] hover:bg-[#00b8a3]/20'
              : 'border-neutral-200 dark:border-[#3c3c3c] text-neutral-700 dark:text-neutral-200 hover:border-[#ffa116] hover:text-[#ffa116]'
          }`}
        >
          <Github className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{githubBadgeText}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#363636] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffa116]"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onPickRandom}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#ffa116] hover:bg-[#f0940b] text-neutral-950 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffa116]"
        >
          <Shuffle className="w-3.5 h-3.5" />
          Pick One
        </button>
      </div>
    </header>
  );
}
