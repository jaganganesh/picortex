import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, GitBranch, Loader2, LogOut, RefreshCw } from 'lucide-react';
import type {
  DeviceAuthSession,
  SyncConfigState,
  SyncProviderId,
  SyncRunResult,
} from '../../shared/types/sync';

interface CloudSyncSectionProps {
  onRunSync: () => Promise<SyncRunResult>;
}

const PROVIDER_LABEL: Record<SyncProviderId, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
};

export function CloudSyncSection({ onRunSync }: CloudSyncSectionProps): React.ReactElement {
  const [status, setStatus] = useState<SyncConfigState | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [authSession, setAuthSession] = useState<DeviceAuthSession | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    if (!window.picortex?.getSyncStatus) {
      setLoadingStatus(false);
      return;
    }
    try {
      const next = await window.picortex.getSyncStatus();
      setStatus(next);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load sync status.',
      });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    return () => stopPolling();
  }, [refreshStatus, stopPolling]);

  const schedulePoll = useCallback(
    (provider: SyncProviderId, deviceCode: string, intervalSeconds: number) => {
      stopPolling();
      pollTimerRef.current = window.setTimeout(async () => {
        if (!window.picortex) return;
        try {
          const poll = await window.picortex.pollSyncDeviceAuth(provider, deviceCode);

          if (poll.status === 'pending') {
            schedulePoll(provider, deviceCode, intervalSeconds);
            return;
          }

          if (poll.status === 'slow_down') {
            schedulePoll(provider, deviceCode, poll.interval ?? intervalSeconds + 5);
            return;
          }

          if (poll.status === 'authorized') {
            setAuthSession(null);
            await refreshStatus();
            setFeedback({
              tone: 'ok',
              text: `Connected to ${PROVIDER_LABEL[provider]} (@${poll.account?.username ?? 'account'}). Private picortex-vault repo is ready.`,
            });
            return;
          }

          setAuthSession(null);
          setFeedback({
            tone: 'error',
            text: poll.error || 'Authorization did not complete.',
          });
        } catch (err) {
          setAuthSession(null);
          setFeedback({
            tone: 'error',
            text: err instanceof Error ? err.message : 'Device authorization failed.',
          });
        }
      }, intervalSeconds * 1000);
    },
    [refreshStatus, stopPolling],
  );

  const handleStartLogin = async (provider: SyncProviderId) => {
    if (!window.picortex) return;
    stopPolling();
    setFeedback(null);
    setCopiedCode(false);

    try {
      const session = await window.picortex.startSyncDeviceAuth(provider);
      setAuthSession(session);
      await window.picortex.openExternalSyncUrl(session.verificationUri);
      schedulePoll(provider, session.deviceCode, session.interval);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof Error ? err.message : `Could not start ${PROVIDER_LABEL[provider]} login.`,
      });
    }
  };

  const handleCancelAuth = () => {
    stopPolling();
    setAuthSession(null);
  };

  const handleCopyCode = async () => {
    if (!authSession) return;
    try {
      await navigator.clipboard.writeText(authSession.userCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await onRunSync();
      await refreshStatus();
      if (res.ok) {
        setFeedback({
          tone: 'ok',
          text: `Synced — ${res.pushedCount} pushed, ${res.pulledCount} pulled, ${res.deletedRemoteCount + res.deletedLocalCount} deleted.`,
        });
      } else {
        setFeedback({ tone: 'error', text: res.error || 'Sync failed.' });
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Sync failed.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.picortex) return;
    stopPolling();
    setAuthSession(null);
    await window.picortex.disconnectSync();
    await refreshStatus();
    setFeedback({ tone: 'ok', text: 'Disconnected cloud sync. Local vault files are untouched.' });
  };

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
          <GitBranch className="h-3.5 w-3.5 text-primary" />
          Atomic Git Sync (GitHub / GitLab)
        </h3>
        {status?.connected && status.provider && (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-500">
            Connected · {PROVIDER_LABEL[status.provider]}
          </span>
        )}
      </div>

      {loadingStatus ? (
        <p className="mt-2 text-xs text-on-surface-variant">Checking sync status…</p>
      ) : authSession ? (
        <div className="mt-3 space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface">
              Finish sign-in on {PROVIDER_LABEL[authSession.provider]}
            </span>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          </div>

          <p className="text-[11px] text-on-surface-variant">
            Enter this one-time code in your browser window to authorize Picortex and create/link
            your private <code className="font-mono">picortex-vault</code> repository:
          </p>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/50 bg-surface px-3 py-2">
            <span className="font-mono text-base font-bold tracking-widest text-primary">
              {authSession.userCode}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant/60 bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container-highest"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  void window.picortex?.openExternalSyncUrl(authSession.verificationUri)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-on-primary hover:opacity-90"
              >
                <ExternalLink className="h-3 w-3" />
                Open Browser
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCancelAuth}
              className="text-[11px] font-medium text-on-surface-variant hover:text-on-surface"
            >
              Cancel sign-in
            </button>
          </div>
        </div>
      ) : status?.connected && status.account ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-on-surface">@{status.account.username}</span>
              {status.repo && (
                <button
                  type="button"
                  onClick={() => void window.picortex?.openExternalSyncUrl(status.repo!.htmlUrl)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
                >
                  {status.repo.fullName}
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              {status.lastSyncedAt
                ? `Last synced: ${new Date(status.lastSyncedAt).toLocaleString()}`
                : 'Not synced yet — click Sync Now to upload your encrypted *.md.enc.json files.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync Now'}
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 space-y-3">
          <p className="text-xs text-on-surface-variant">
            Sign in to auto-create a private <code className="font-mono">picortex-vault</code>{' '}
            repository and sync only encrypted <code className="font-mono">*.md.enc.json</code>{' '}
            files. Plaintext never leaves your device.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!status?.configuredProviders.github}
              onClick={() => void handleStartLogin('github')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-40"
            >
              <GitBranch className="h-3.5 w-3.5" />
              Login with GitHub
            </button>

            <button
              type="button"
              disabled={!status?.configuredProviders.gitlab}
              onClick={() => void handleStartLogin('gitlab')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest disabled:opacity-40"
            >
              <GitBranch className="h-3.5 w-3.5 text-amber-500" />
              Login with GitLab
            </button>
          </div>

          {status && (!status.configuredProviders.github || !status.configuredProviders.gitlab) && (
            <p className="text-[11px] text-on-surface-variant">
              Missing in <code className="font-mono">.env</code>:{' '}
              {!status.configuredProviders.github && 'GITHUB_CLIENT_ID '}
              {!status.configuredProviders.gitlab && 'GITLAB_CLIENT_ID'}
            </p>
          )}
        </div>
      )}

      {feedback && (
        <p
          className={`mt-2.5 text-xs font-medium ${
            feedback.tone === 'ok' ? 'text-emerald-500' : 'text-error'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
