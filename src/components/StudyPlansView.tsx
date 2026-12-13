import { BookOpen, ArrowRight } from 'lucide-react';
import type { StudyPlanMeta } from '../shared/types.ts';

interface StudyPlansViewProps {
  studyPlans: StudyPlanMeta[];
  onSelectPlan: (planId: string) => void;
}

export function StudyPlansView({ studyPlans, onSelectPlan }: StudyPlansViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">
          Curated Study Plans
        </h1>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Structured interview roadmaps across algorithms, data structures, SQL, and JavaScript — completely unlocked.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {studyPlans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => onSelectPlan(plan.id)}
            className="text-left rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] p-5 hover:border-[#ffa116] transition-colors flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="w-10 h-10 rounded-lg bg-[#ffa116]/15 text-[#ffa116] flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  {plan.totalCount} problems
                </span>
              </div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {plan.title}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                {plan.subtitle}
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ffa116]">
              Open track <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
