"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Icon from "@/shared/components/Icon";
import { Badge, Button } from "@/shared/components";

interface ModelSyncCycleReport {
  status: "completed" | "skipped" | "failed";
  startedAt: string;
  completedAt: string;
  connections: number;
  succeeded: number;
  failed: number;
}

interface ModelSyncStatus {
  running: boolean;
  cycleRunning: boolean;
  configuredIntervalMs: number | null;
  intervalMs: number | null;
  startupDelayMs: number;
  staggerOffsetMs: number;
  lastSyncAt: string | null;
  lastCycle: ModelSyncCycleReport | null;
}

interface SyncInitializePayload {
  initialized?: boolean;
  modelSyncInitialized?: boolean;
  modelSync?: ModelSyncStatus;
}

function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms >= 3_600_000) {
    const hours = ms / 3_600_000;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
  }
  if (ms >= 60_000) {
    const minutes = ms / 60_000;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}m`;
  }
  return `${Math.round(ms / 1000)}s`;
}

function formatTimestamp(value: string | null): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  return new Date(parsed).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function ModelSyncStatusCard() {
  const t = useTranslations("providers");
  const [status, setStatus] = useState<ModelSyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = useCallback(() => {
    setLoading(true);
    setFailed(false);
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch("/api/sync/initialize", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("sync status request failed");
        return (await response.json()) as SyncInitializePayload;
      })
      .then((payload) => {
        if (!active) return;
        if (!payload.modelSync) throw new Error("missing model sync status");
        setStatus(payload.modelSync);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setFailed(true);
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const lastSync = formatTimestamp(status?.lastSyncAt ?? null);
  const interval = status?.intervalMs ?? status?.configuredIntervalMs ?? null;
  const lastCycle = status?.lastCycle ?? null;

  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-bg-subtle/40 px-3 py-2 text-2xs text-text-muted"
      data-testid="model-sync-status-card"
    >
      <span className="flex items-center gap-1.5 font-medium text-text-main">
        <Icon name="sync" size={14} />
        {t("modelSyncTitle")}
      </span>

      {loading && !status ? (
        <span data-testid="model-sync-status-loading">{t("modelSyncChecking")}</span>
      ) : null}

      {failed && !status ? (
        <span className="flex items-center gap-2 text-error" role="alert">
          {t("modelSyncFailed")}
          <Button
            variant="outline"
            size="2xs"
            onClick={refresh}
            data-testid="model-sync-status-retry"
          >
            {t("modelSyncRetry")}
          </Button>
        </span>
      ) : null}

      {status ? (
        <>
          <Badge
            size="sm"
            variant={status.running ? "success" : "default"}
            data-testid="model-sync-status-state"
          >
            {status.running ? t("modelSyncRunning") : t("modelSyncDisabled")}
          </Badge>
          {status.cycleRunning ? (
            <span data-testid="model-sync-status-cycle-running">
              {t("modelSyncCycleInProgress")}
            </span>
          ) : null}
          {status.running ? (
            <span data-testid="model-sync-status-interval">
              {t("modelSyncEvery", { interval: formatDuration(interval) })}
            </span>
          ) : null}
          <span data-testid="model-sync-status-last-sync">
            {lastSync ? t("modelSyncLastSync", { time: lastSync }) : t("modelSyncNeverSynced")}
          </span>
          {lastCycle ? (
            <span data-testid="model-sync-status-last-cycle">
              {lastCycle.status === "completed"
                ? t("modelSyncLastCycleCompleted", {
                    succeeded: lastCycle.succeeded,
                    connections: lastCycle.connections,
                  })
                : lastCycle.status === "skipped"
                  ? t("modelSyncLastCycleSkipped")
                  : t("modelSyncLastCycleFailed")}
            </span>
          ) : null}
        </>
      ) : null}

      <Button
        variant="ghost"
        size="icon-2xs"
        tone="muted"
        onClick={refresh}
        disabled={loading}
        className="ml-auto"
        aria-label={t("modelSyncRefresh")}
        data-testid="model-sync-status-refresh"
      >
        <Icon name="autorenew" size={13} />
      </Button>
    </div>
  );
}
