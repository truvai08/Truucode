import { useState } from 'react';
import { CheckCircle2, ExternalLink, Github, History, Loader2, Upload, XCircle } from 'lucide-react';
import type { GitHubConfig, SubmissionRecord } from '../shared/types.ts';
import { buildGitHubNewFileUrl } from '../utils/githubFormat.ts';

interface SubmissionsViewProps {
  submissions: SubmissionRecord[];
  onOpenProblem: (slug: string) => void;
  githubConnected: boolean;
  githubConfig?: GitHubConfig;
  onOpenGitHubModal: () => void;
  onPushSubmission: (sub: SubmissionRecord) => Promise<{ ok: boolean; error?: string }>;
}

export function SubmissionsView({
  submissions,
  onOpenProblem,
  githubConnected,
  githubConfig,
  onOpenGitHubModal,
  onPushSubmission,
}: SubmissionsViewProps) {
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [pushError, setPushError] = useState('');
  const githubRepoConfigured = Boolean(githubConfig?.owner && githubConfig?.repo);

  const handlePush = async (sub: SubmissionRecord) => {
    if (!githubConnected || !githubRepoConfigured) {
      onOpenGitHubModal();
      return;
    }
    setPushError('');
    setPushingId(sub.id);
    try {
      const res = await onPushSubmission(sub);
      if (!res.ok && res.error) {
        setPushError(res.error);
      }
    } finally {
      setPushingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">
            Submission History
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Every run submitted across all 4,138 problems is saved here and can be synced to GitHub.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenGitHubModal}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-neutral-200 dark:border-[#3c3c3c] bg-white dark:bg-[#282828] hover:border-[#ffa116] text-neutral-800 dark:text-neutral-100 whitespace-nowrap"
        >
          <Github className="w-4 h-4" />
          {githubConnected ? 'GitHub Sync Settings' : 'Connect GitHub'}
        </button>
      </div>

      {pushError && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg text-xs bg-[#ff375f]/10 border border-[#ff375f]/30 text-[#ff375f]">
          {pushError}
        </div>
      )}

      {submissions.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] py-16 px-4 text-center">
          <History className="w-8 h-8 text-neutral-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-neutral-900 dark:text-white">
            No submissions recorded yet
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Open any problem and click Submit to record your solution runtime and test results.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-200 dark:border-[#333333] bg-white dark:bg-[#282828] overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-[#333333] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <th className="py-3 px-4">Problem</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4 text-right">Runtime</th>
                <th className="py-3 px-4 text-right">Submitted</th>
                <th className="py-3 px-4 text-right">GitHub</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr
                  key={sub.id}
                  className="border-b border-neutral-100 dark:border-[#2f2f2f] last:border-b-0 hover:bg-neutral-50 dark:hover:bg-[#303030]"
                >
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenProblem(sub.slug)}
                      className="font-medium text-neutral-900 dark:text-white hover:text-[#ffa116] text-left"
                    >
                      <span className="font-mono tabular-nums text-neutral-400 mr-1.5">
                        {sub.problemId}.
                      </span>
                      {sub.title}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
                        sub.status === 'Accepted' ? 'text-[#00b8a3]' : 'text-[#ff375f]'
                      }`}
                    >
                      {sub.status === 'Accepted' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {sub.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-neutral-600 dark:text-neutral-300">
                    {sub.language}
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                    {sub.runtimeMs} ms
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {new Date(sub.timestamp).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {sub.githubUrl ? (
                      <a
                        href={sub.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#00b8a3] hover:underline"
                      >
                        Synced <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : sub.status === 'Accepted' ? (
                      githubConnected && githubRepoConfigured ? (
                        <button
                          type="button"
                          disabled={pushingId === sub.id}
                          onClick={() => handlePush(sub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-[#404040] text-xs hover:border-[#ffa116] hover:text-[#ffa116] disabled:opacity-50"
                        >
                          {pushingId === sub.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          Push
                        </button>
                      ) : (() => {
                        const quick =
                          githubConfig?.owner && githubConfig?.repo
                            ? buildGitHubNewFileUrl({
                                owner: githubConfig.owner,
                                repo: githubConfig.repo,
                                branch: githubConfig.branch,
                                problem: {
                                  id: sub.problemId,
                                  frontendId: String(sub.problemId),
                                  title: sub.title,
                                  slug: sub.slug,
                                  difficulty: 'Medium',
                                },
                                langSlug: sub.language,
                                layout: githubConfig.layout,
                                code: sub.code,
                                runtimeMs: sub.runtimeMs,
                              })
                            : null;
                        return quick ? (
                          <a
                            href={quick.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2cbb5d]/40 text-xs font-medium text-[#2cbb5d] hover:bg-[#2cbb5d]/10"
                          >
                            Commit <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenGitHubModal}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-[#404040] text-xs hover:border-[#ffa116] hover:text-[#ffa116]"
                          >
                            Set Repo
                          </button>
                        );
                      })()
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
