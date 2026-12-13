import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Github,
  Link2Off,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  GitHubAuthStatus,
  GitHubConfig,
  GitHubDeviceFlowPollResponse,
  GitHubDeviceFlowStartResponse,
  GitHubFolderLayout,
  GitHubRepoSummary,
  UserProgress,
} from '../shared/types.ts';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin.ts';

interface GitHubConnectorModalProps {
  open: boolean;
  onClose: () => void;
  authStatus: GitHubAuthStatus;
  config: GitHubConfig;
  onRefreshAuth: () => Promise<void>;
  onProgressUpdated: (progress: UserProgress) => void;
}

const DEV_CALLBACK_URL =
  'https://ais-dev-wjsuaj4sbdtpzjzrdpsep6-1013910795957.asia-southeast1.run.app/auth/callback';
const SHARED_CALLBACK_URL =
  'https://ais-pre-wjsuaj4sbdtpzjzrdpsep6-1013910795957.asia-southeast1.run.app/auth/callback';

export function GitHubConnectorModal({
  open,
  onClose,
  authStatus,
  config,
  onRefreshAuth,
  onProgressUpdated,
}: GitHubConnectorModalProps) {
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const deviceTimerRef = useRef<number | null>(null);

  const [connecting, setConnecting] = useState(false);
  const [deviceFlow, setDeviceFlow] = useState<GitHubDeviceFlowStartResponse | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  const [owner, setOwner] = useState(config.owner || '');
  const [repo, setRepo] = useState(config.repo || '');
  const [branch, setBranch] = useState(config.branch || 'main');
  const [layout, setLayout] = useState<GitHubFolderLayout>(config.layout || 'problem-folder');
  const [autoPush, setAutoPush] = useState(config.autoPush ?? true);
  const [includeReadme, setIncludeReadme] = useState(config.includeReadme ?? true);

  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState('trucode-solutions');
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);
  const [creatingRepo, setCreatingRepo] = useState(false);

  const [savingConfig, setSavingConfig] = useState(false);
  const [showOAuthHelp, setShowOAuthHelp] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );
  const [copiedUrl, setCopiedUrl] = useState('');

  useEffect(() => {
    setOwner(config.owner || authStatus.user?.login || '');
    setRepo(config.repo || '');
    setBranch(config.branch || 'main');
    setLayout(config.layout || 'problem-folder');
    setAutoPush(config.autoPush ?? true);
    setIncludeReadme(config.includeReadme ?? true);
  }, [config, authStatus.user?.login, open]);

  const fetchRepos = async () => {
    if (!authStatus.connected) return;
    setLoadingRepos(true);
    try {
      const res = await fetch('/api/github/repos');
      const data = (await res.json()) as { repos?: GitHubRepoSummary[]; error?: string };
      if (res.ok && data.repos) {
        setRepos(data.repos);
      }
    } catch {
      // Ignore silent list refresh failures
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    if (open) {
      onRefreshAuth().catch(() => {});
      if (authStatus.connected) {
        fetchRepos();
      }
    }
  }, [open, authStatus.connected]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (popupRef.current && event.source !== popupRef.current) return;

      const payload = event.data as { type?: string; error?: string } | null;
      if (!payload || typeof payload.type !== 'string') return;

      if (payload.type === 'OAUTH_AUTH_SUCCESS') {
        setConnecting(false);
        setFeedback({ kind: 'success', text: 'GitHub profile connected to TruuCode.' });
        onRefreshAuth().catch(() => {});
      } else if (payload.type === 'OAUTH_AUTH_ERROR') {
        setConnecting(false);
        setFeedback({
          kind: 'error',
          text: payload.error || 'GitHub authentication could not be completed.',
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
      if (deviceTimerRef.current !== null) {
        window.clearTimeout(deviceTimerRef.current);
      }
    };
  }, [onRefreshAuth]);

  const stopDevicePolling = () => {
    if (deviceTimerRef.current !== null) {
      window.clearTimeout(deviceTimerRef.current);
      deviceTimerRef.current = null;
    }
  };

  if (!open) return null;

  const handleCopy = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedUrl(val);
    setTimeout(() => setCopiedUrl(''), 1500);
  };

  const scheduleDevicePoll = (intervalSec: number) => {
    stopDevicePolling();
    deviceTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/auth/device/poll', {
          method: 'POST',
          credentials: 'include',
        });
        const data = (await res.json()) as GitHubDeviceFlowPollResponse;
        if (data.status === 'connected') {
          stopDevicePolling();
          setDeviceFlow(null);
          setConnecting(false);
          setFeedback({ kind: 'success', text: 'GitHub profile connected to TruuCode.' });
          await onRefreshAuth();
          return;
        }
        if (data.status === 'pending') {
          scheduleDevicePoll(Math.max(5, data.interval || intervalSec));
          return;
        }
        stopDevicePolling();
        setDeviceFlow(null);
        setConnecting(false);
        setFeedback({
          kind: 'error',
          text: data.error || 'GitHub authorization expired or was cancelled.',
        });
      } catch {
        scheduleDevicePoll(Math.max(5, intervalSec));
      }
    }, Math.max(5, intervalSec) * 1000);
  };

  const handleConnectGitHub = async () => {
    setFeedback(null);
    setConnecting(true);
    stopDevicePolling();
    try {
      const res = await fetch('/api/auth/device/start', {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json()) as GitHubDeviceFlowStartResponse & { error?: string };
      if (!res.ok || !data.userCode || !data.verificationUri) {
        setConnecting(false);
        setFeedback({
          kind: 'error',
          text: data.error || 'Could not start GitHub login.',
        });
        return;
      }

      setDeviceFlow(data);
      setCodeCopied(false);
      scheduleDevicePoll(data.interval || 5);
    } catch {
      setConnecting(false);
      setFeedback({ kind: 'error', text: 'Failed to connect to GitHub login service.' });
    }
  };

  const handleCancelDeviceFlow = async () => {
    stopDevicePolling();
    setDeviceFlow(null);
    setConnecting(false);
    try {
      await fetch('/api/auth/device/cancel', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore cleanup errors
    }
  };

  const handleCopyCodeAndOpenGitHub = () => {
    if (!deviceFlow) return;
    navigator.clipboard?.writeText(deviceFlow.userCode).catch(() => {});
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2500);
    window.open(deviceFlow.verificationUri, '_blank', 'noopener,noreferrer');
  };

  const handleConnectPopupOAuth = async () => {
    setFeedback(null);
    setConnecting(true);
    try {
      const res = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setConnecting(false);
        setFeedback({
          kind: 'error',
          text: data.error || 'OAuth credentials are not configured yet.',
        });
        return;
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setFeedback({
          kind: 'error',
          text: 'Popup was blocked. Please allow popups for this site and retry.',
        });
        return;
      }
      popupRef.current = popup;

      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          if (pollTimerRef.current !== null) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          popupRef.current = null;
          setConnecting(false);
          onRefreshAuth().catch(() => {});
        }
      }, 500);
    } catch {
      setConnecting(false);
      setFeedback({ kind: 'error', text: 'Failed to start GitHub OAuth flow.' });
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setFeedback(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      setRepos([]);
      await onRefreshAuth();
      setFeedback({ kind: 'success', text: 'Disconnected from GitHub.' });
    } catch {
      setFeedback({ kind: 'error', text: 'Could not disconnect cleanly.' });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCreateRepo = async () => {
    const trimmed = newRepoName.trim();
    if (!trimmed) return;
    setCreatingRepo(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/github/repos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed, isPrivate: newRepoPrivate }),
      });
      const data = (await res.json()) as {
        repo?: GitHubRepoSummary;
        progress?: UserProgress;
        error?: string;
      };
      if (!res.ok || !data.repo) {
        setFeedback({ kind: 'error', text: data.error || 'Repository creation failed' });
        return;
      }
      setRepos((prev) => [data.repo!, ...prev]);
      setOwner(data.repo.ownerLogin);
      setRepo(data.repo.name);
      setBranch(data.repo.defaultBranch || 'main');
      setShowCreateRepo(false);
      if (data.progress) onProgressUpdated(data.progress);
      setFeedback({
        kind: 'success',
        text: `Created ${data.repo.fullName} and selected it for auto-push.`,
      });
    } catch {
      setFeedback({ kind: 'error', text: 'Network error while creating repository.' });
    } finally {
      setCreatingRepo(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/github/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: owner.trim(),
          repo: repo.trim(),
          branch: branch.trim() || 'main',
          layout,
          autoPush,
          includeReadme,
        }),
      });
      const data = (await res.json()) as { progress?: UserProgress; error?: string };
      if (!res.ok || !data.progress) {
        setFeedback({ kind: 'error', text: data.error || 'Could not save settings.' });
        return;
      }
      onProgressUpdated(data.progress);
      setFeedback({ kind: 'success', text: 'TruuCode GitHub sync preferences saved.' });
    } catch {
      setFeedback({ kind: 'error', text: 'Failed to save settings.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const previewPath =
    layout === 'flat'
      ? '0001-two-sum.js'
      : layout === 'difficulty-folder'
        ? 'Easy/0001-two-sum/0001-two-sum.js'
        : '0001-two-sum/0001-two-sum.js';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gh-connector-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-[#343434] bg-white dark:bg-[#242424] text-neutral-900 dark:text-[#eff1f6] shadow-2xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 px-5 py-4 bg-white dark:bg-[#242424] border-b border-neutral-200 dark:border-[#343434] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-[#161b22] text-white flex items-center justify-center border border-neutral-700">
              <Github className="w-4 h-4" />
            </div>
            <div>
              <h2 id="gh-connector-title" className="text-sm font-bold text-neutral-900 dark:text-white">
                TruuCode GitHub Connector
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Automatically push Accepted solutions and problem notes to your GitHub profile
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub Connector"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#323232]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-lg text-xs border ${
                feedback.kind === 'success'
                  ? 'bg-[#00b8a3]/10 border-[#00b8a3]/30 text-[#00b8a3]'
                  : 'bg-[#ff375f]/10 border-[#ff375f]/30 text-[#ff375f]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Account Connection Card */}
          <div className="rounded-xl border border-neutral-200 dark:border-[#343434] bg-neutral-50 dark:bg-[#1e1e1e] p-4">
            {authStatus.connected && authStatus.user ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={authStatus.user.avatarUrl}
                    alt={authStatus.user.login}
                    className="w-10 h-10 rounded-full border border-neutral-300 dark:border-[#404040]"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                        {authStatus.user.name || authStatus.user.login}
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-[#00b8a3] shrink-0" />
                    </div>
                    <a
                      href={authStatus.user.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400 hover:text-[#ffa116]"
                    >
                      @{authStatus.user.login}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-[#404040] text-neutral-700 dark:text-neutral-200 hover:border-[#ff375f] hover:text-[#ff375f] transition-colors whitespace-nowrap"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                      Connect your GitHub Account
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Authorize TruuCode with <code className="font-mono">repo</code> access to commit solved problems directly.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={connecting || !authStatus.configured}
                    onClick={handleConnectGitHub}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#2cbb5d] hover:bg-[#26a351] text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {connecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Github className="w-3.5 h-3.5" />
                    )}
                    {connecting ? 'Authorizing...' : 'Connect GitHub'}
                  </button>
                </div>

                {deviceFlow && (
                  <div className="rounded-xl border border-[#2cbb5d]/40 bg-[#2cbb5d]/10 p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                          Enter this code on GitHub to authorize TruuCode
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5">
                          Works in every browser tab without any Redirect URI setup.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelDeviceFlow}
                        className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-white underline"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-white dark:bg-[#141414] border border-neutral-200 dark:border-[#333333]">
                      <div className="flex items-center gap-2.5">
                        <code className="text-lg font-mono font-bold tracking-[0.18em] text-neutral-900 dark:text-white select-all">
                          {deviceFlow.userCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(deviceFlow.userCode).catch(() => {});
                            setCodeCopied(true);
                            setTimeout(() => setCodeCopied(false), 2000);
                          }}
                          aria-label="Copy GitHub verification code"
                          className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                        >
                          {codeCopied ? (
                            <Check className="w-4 h-4 text-[#00b8a3]" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyCodeAndOpenGitHub}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2cbb5d] hover:bg-[#26a351] text-white transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {codeCopied ? 'Copied! Opening GitHub...' : 'Copy Code & Open GitHub'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin text-[#2cbb5d]" />
                        Waiting for authorization on GitHub...
                      </span>
                      <a
                        href={deviceFlow.verificationUri}
                        target="_blank"
                        rel="noreferrer"
                        className="underline hover:text-[#ffa116]"
                      >
                        Open {deviceFlow.verificationUri}
                      </a>
                    </div>
                  </div>
                )}

                {authStatus.configured ? (
                  authStatus.popupOAuthConfigured && !deviceFlow ? (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowOAuthHelp((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400 hover:text-[#ffa116]"
                      >
                        <span>Advanced: Browser Popup OAuth</span>
                        <ChevronDown
                          className={`w-3 h-3 transition-transform ${showOAuthHelp ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {showOAuthHelp && (
                        <div className="mt-2 space-y-2 rounded-lg border border-neutral-200 dark:border-[#333333] bg-white/70 dark:bg-[#141414] p-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Requires matching callback URL on GitHub:
                            </span>
                            <button
                              type="button"
                              onClick={handleConnectPopupOAuth}
                              className="px-2.5 py-1 rounded border border-neutral-300 dark:border-[#404040] text-[11px] font-medium hover:border-[#ffa116] hover:text-[#ffa116]"
                            >
                              Try Popup OAuth
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-[#1d1d1d] border border-neutral-200 dark:border-[#333333]">
                            <code className="text-[11px] font-mono text-neutral-800 dark:text-neutral-200 break-all">
                              {authStatus.expectedCallbackUrl || `${window.location.origin}/auth/callback`}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  authStatus.expectedCallbackUrl ||
                                    `${window.location.origin}/auth/callback`
                                )
                              }
                              aria-label="Copy Active Callback URL"
                              className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white shrink-0"
                            >
                              {copiedUrl ===
                              (authStatus.expectedCallbackUrl ||
                                `${window.location.origin}/auth/callback`) ? (
                                <Check className="w-3.5 h-3.5 text-[#00b8a3]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null
                ) : (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowOAuthHelp((v) => !v)}
                        className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-[#ffc01e] hover:underline"
                      >
                        <span>OAuth Auto-Push Setup (Optional)</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${showOAuthHelp ? 'rotate-180' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRefreshAuth().catch(() => {})}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/40 text-[11px] font-medium text-amber-700 dark:text-[#ffc01e] hover:bg-amber-500/10"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Re-check Secrets
                      </button>
                    </div>
                    <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      No Secrets needed for <strong>1-Click GitHub Commit</strong>: just enter your GitHub Username &amp; Repository below and save. For silent background auto-push, configure OAuth secrets.
                    </p>
                    {showOAuthHelp && (
                      <div className="space-y-1.5 pt-1 border-t border-amber-500/20">
                        <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                          Create an OAuth App at{' '}
                          <a
                            href="https://github.com/settings/developers"
                            target="_blank"
                            rel="noreferrer"
                            className="underline font-medium hover:text-[#ffa116]"
                          >
                            github.com/settings/developers
                          </a>
                          , paste a callback URL below, and set{' '}
                          <code className="font-mono">GITHUB_CLIENT_ID</code> &amp;{' '}
                          <code className="font-mono">GITHUB_CLIENT_SECRET</code> in AI Studio{' '}
                          <strong>Settings &gt; Secrets</strong>.
                        </p>
                        {[
                          { label: 'Dev Callback URL', url: DEV_CALLBACK_URL },
                          { label: 'Shared Callback URL', url: SHARED_CALLBACK_URL },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white/80 dark:bg-[#141414] border border-neutral-200 dark:border-[#333333]"
                          >
                            <div className="min-w-0">
                              <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">
                                {item.label}
                              </span>
                              <code className="text-[11px] font-mono text-neutral-800 dark:text-neutral-200 break-all">
                                {item.url}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.url)}
                              aria-label={`Copy ${item.label}`}
                              className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white shrink-0"
                            >
                              {copiedUrl === item.url ? (
                                <Check className="w-3.5 h-3.5 text-[#00b8a3]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Target Repository & Branch */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5">
                <FolderGit2 className="w-3.5 h-3.5 text-[#ffa116]" />
                Target Repository
              </label>

              {authStatus.connected && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchRepos}
                    disabled={loadingRepos}
                    className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingRepos ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateRepo((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#ffa116] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Repo
                  </button>
                </div>
              )}
            </div>

            {showCreateRepo && authStatus.connected && (
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-[#383838] bg-neutral-50 dark:bg-[#1c1c1c] space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newRepoName}
                    onChange={(e) => setNewRepoName(e.target.value)}
                    placeholder="trucode-solutions"
                    className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono border border-neutral-200 dark:border-[#3c3c3c] bg-white dark:bg-[#141414] focus:outline-none focus:border-[#ffa116]"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300 px-2">
                    <input
                      type="checkbox"
                      checked={newRepoPrivate}
                      onChange={(e) => setNewRepoPrivate(e.target.checked)}
                      className="accent-[#ffa116]"
                    />
                    <Lock className="w-3 h-3" />
                    Private
                  </label>
                  <button
                    type="button"
                    disabled={creatingRepo || !newRepoName.trim()}
                    onClick={handleCreateRepo}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#ffa116] hover:bg-[#e8910e] text-neutral-950 disabled:opacity-50 whitespace-nowrap"
                  >
                    {creatingRepo ? 'Creating...' : 'Create Repo'}
                  </button>
                </div>
              </div>
            )}

            {authStatus.connected && repos.length > 0 && (
              <select
                aria-label="Choose existing GitHub repository"
                value={repos.some((r) => r.name === repo && r.ownerLogin === owner) ? `${owner}/${repo}` : ''}
                onChange={(e) => {
                  const found = repos.find((r) => r.fullName === e.target.value);
                  if (found) {
                    setOwner(found.ownerLogin);
                    setRepo(found.name);
                    setBranch(found.defaultBranch || 'main');
                  }
                }}
                className="w-full px-3 py-2 rounded-lg text-xs border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1b1b1b] focus:outline-none focus:border-[#ffa116]"
              >
                <option value="">Select from your repositories ({repos.length})...</option>
                {repos.map((r) => (
                  <option key={r.id} value={r.fullName}>
                    {r.fullName} {r.private ? '(Private)' : '(Public)'}
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                  Owner
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="your-github-username"
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-mono border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1b1b1b] focus:outline-none focus:border-[#ffa116]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                  Repository
                </label>
                <input
                  type="text"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  placeholder="trucode-solutions"
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-mono border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1b1b1b] focus:outline-none focus:border-[#ffa116]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                  Branch
                </label>
                <div className="relative">
                  <GitBranch className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs font-mono border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1b1b1b] focus:outline-none focus:border-[#ffa116]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Folder Structure & Sync Options */}
          <div className="space-y-3 pt-1 border-t border-neutral-200 dark:border-[#333333]">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1.5">
                Folder Structure
              </label>
              <select
                aria-label="Folder structure"
                value={layout}
                onChange={(e) => setLayout(e.target.value as GitHubFolderLayout)}
                className="w-full px-3 py-2 rounded-lg text-xs border border-neutral-200 dark:border-[#383838] bg-white dark:bg-[#1b1b1b] focus:outline-none focus:border-[#ffa116]"
              >
                <option value="problem-folder">Problem Folder (0001-two-sum/0001-two-sum.ext)</option>
                <option value="difficulty-folder">
                  By Difficulty (Easy/0001-two-sum/0001-two-sum.ext)
                </option>
                <option value="flat">Flat Root (0001-two-sum.ext)</option>
              </select>
              <p className="mt-1 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                Preview: {previewPath}
              </p>
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-neutral-200 dark:border-[#343434] cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-white">
                    Auto-push on Accepted Submit
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Automatically commit your solution whenever Submit passes all test cases
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoPush}
                  onChange={(e) => setAutoPush(e.target.checked)}
                  className="w-4 h-4 accent-[#2cbb5d]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-neutral-200 dark:border-[#343434] cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-white">
                    Include Problem README.md
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Save problem statement, difficulty, topics, and runtime stats alongside code
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeReadme}
                  onChange={(e) => setIncludeReadme(e.target.checked)}
                  className="w-4 h-4 accent-[#ffa116]"
                />
              </label>
            </div>
          </div>

          {/* Last Sync Info */}
          {(config.lastPushAt || config.lastError) && (
            <div className="rounded-lg border border-neutral-200 dark:border-[#343434] bg-neutral-50 dark:bg-[#1b1b1b] p-3 text-xs">
              {config.lastError ? (
                <p className="text-[#ff375f]">Last push error: {config.lastError}</p>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-500 dark:text-neutral-400">
                    Last synced: {new Date(config.lastPushAt!).toLocaleString()}
                  </span>
                  {config.lastPushUrl && (
                    <a
                      href={config.lastPushUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#00b8a3] hover:underline"
                    >
                      View File <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-[#343434] bg-neutral-50 dark:bg-[#1f1f1f] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-[#323232]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={savingConfig}
            onClick={handleSaveConfig}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#ffa116] hover:bg-[#ee9208] text-neutral-950 disabled:opacity-50 whitespace-nowrap"
          >
            {savingConfig ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
}
