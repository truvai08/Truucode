import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FolderPlus,
  Layers,
  ListChecks,
  Plus,
  Star,
} from 'lucide-react';
import type { CustomList, StudyPlanMeta } from '../shared/types.ts';

interface LeftSidebarProps {
  totalProblems: number;
  solvedCount: number;
  favoriteCount: number;
  activeStudyPlan: string;
  activeListId: string;
  activeStatus: string;
  studyPlans: StudyPlanMeta[];
  customLists: CustomList[];
  onSelectLibraryAll: () => void;
  onSelectStatusFilter: (status: string) => void;
  onSelectStudyPlan: (planId: string) => void;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string) => void;
}

export function LeftSidebar({
  totalProblems,
  solvedCount,
  favoriteCount,
  activeStudyPlan,
  activeListId,
  activeStatus,
  studyPlans,
  customLists,
  onSelectLibraryAll,
  onSelectStatusFilter,
  onSelectStudyPlan,
  onSelectList,
  onCreateList,
}: LeftSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newListName, setNewListName] = useState('');

  const handleSubmitNewList = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    onCreateList(trimmed);
    setNewListName('');
    setCreating(false);
  };

  const isAllActive = !activeStudyPlan && !activeListId && activeStatus === 'All';

  return (
    <aside className="w-full lg:w-[224px] shrink-0 flex flex-col gap-5 text-sm">
      {/* Library Section */}
      <div>
        <div className="px-2.5 mb-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
          Library
        </div>
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={onSelectLibraryAll}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${
              isAllActive
                ? 'bg-neutral-200/80 dark:bg-[#2c2c2c] text-neutral-900 dark:text-white font-semibold'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#262626]'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Layers className="w-4 h-4 text-[#ffa116] shrink-0" />
              <span className="truncate">All Code Essentials</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              {totalProblems}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStatusFilter('Solved')}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${
              activeStatus === 'Solved' && !activeStudyPlan && !activeListId
                ? 'bg-neutral-200/80 dark:bg-[#2c2c2c] text-neutral-900 dark:text-white font-semibold'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#262626]'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <CheckCircle2 className="w-4 h-4 text-[#00b8a3] shrink-0" />
              <span className="truncate">Solved</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              {solvedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectList('favorites')}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${
              activeListId === 'favorites'
                ? 'bg-neutral-200/80 dark:bg-[#2c2c2c] text-neutral-900 dark:text-white font-semibold'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#262626]'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Star className="w-4 h-4 text-[#ffc01e] shrink-0" />
              <span className="truncate">Favorites</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              {favoriteCount}
            </span>
          </button>
        </div>
      </div>

      {/* Study Plans Section */}
      <div className="border-t border-neutral-200 dark:border-[#2c2c2c] pt-4">
        <div className="px-2.5 mb-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
          Study Plans
        </div>
        <div className="flex flex-col gap-0.5">
          {studyPlans.map((plan) => {
            const active = activeStudyPlan === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => onSelectStudyPlan(active ? '' : plan.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-neutral-200/80 dark:bg-[#2c2c2c] text-neutral-900 dark:text-white font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#262626]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <BookOpen className="w-4 h-4 text-neutral-400 shrink-0" />
                  <span className="truncate">{plan.title}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  {plan.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* My Lists Section */}
      <div className="border-t border-neutral-200 dark:border-[#2c2c2c] pt-4">
        <div className="px-2.5 mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            My Lists
          </span>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            aria-label="Create new list"
            className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#2c2c2c] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {creating && (
          <form onSubmit={handleSubmitNewList} className="px-2 mb-2 flex gap-1.5">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="List name..."
              autoFocus
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-neutral-300 dark:border-[#3e3e3e] bg-white dark:bg-[#1a1a1a] text-neutral-900 dark:text-white focus:outline-none focus:border-[#ffa116]"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#ffa116] text-neutral-950 hover:bg-[#f0940b] shrink-0"
            >
              Add
            </button>
          </form>
        )}

        <div className="flex flex-col gap-0.5">
          {customLists.map((list) => {
            const active = activeListId === list.id;
            return (
              <button
                key={list.id}
                type="button"
                onClick={() => onSelectList(active ? '' : list.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-neutral-200/80 dark:bg-[#2c2c2c] text-neutral-900 dark:text-white font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#262626]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <ListChecks className="w-4 h-4 text-neutral-400 shrink-0" />
                  <span className="truncate">{list.name}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  {list.slugs.length}
                </span>
              </button>
            );
          })}

          {!creating && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#262626] transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New Study List
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
