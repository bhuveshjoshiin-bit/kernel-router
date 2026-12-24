"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/components";
import { GradientText, Reveal, ShinyText, SpotlightCard } from "@/shared/components/reactbits";
import Icon from "@/shared/components/Icon";
import {
  formatKernelTokens,
  formatKernelTokensExact,
  type KernelTokenStats,
} from "@/shared/types/kernelTokenStats";
import type { FreeTierSummary } from "@/shared/types/freeTierSummary";

function requestLabel(t: ReturnType<typeof useTranslations>, count: number): string {
  return count === 1
    ? t("tokenStatsRequestsSingle", { count })
    : t("tokenStatsRequests", { count });
}

function TokenCard({
  icon,
  title,
  value,
  exactValue,
  subtitle,
  footer,
  testId,
  children,
}: {
  icon: string;
  title: string;
  value: string;
  exactValue?: string;
  subtitle: string;
  footer?: string;
  testId: string;
  children?: ReactNode;
}) {
  return (
    <SpotlightCard
      className="kr-glass-card flex min-w-0 flex-col gap-1.5 rounded-xl p-3.5"
      data-testid={testId}
    >
      <div className="flex items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon name={icon} size={15} />
        </span>
        <span className="min-w-0 truncate text-xs font-semibold text-text-main">{title}</span>
      </div>
      <GradientText className="block truncate text-xl font-semibold tabular-nums">
        <span title={exactValue ?? value}>{value}</span>
      </GradientText>
      <span className="text-2xs leading-4 text-text-muted">{subtitle}</span>
      {children}
      {footer ? <span className="text-2xs leading-4 text-text-muted">{footer}</span> : null}
    </SpotlightCard>
  );
}

export default function HomeTokenStatsCards() {
  const t = useTranslations("home");
  const [stats, setStats] = useState<KernelTokenStats | null>(null);
  const [summary, setSummary] = useState<FreeTierSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  const retry = useCallback(() => {
    setLoading(true);
    setSummaryLoading(true);
    setFailed(false);
    setSummaryFailed(false);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadJson = async <T,>(url: string, errorMessage: string): Promise<T> => {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error(errorMessage);
      return (await response.json()) as T;
    };

    loadJson<KernelTokenStats>("/api/system/token-stats", "token stats request failed")
      .then((payload) => {
        if (!active) return;
        setStats(payload);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setFailed(true);
        setLoading(false);
      });

    loadJson<FreeTierSummary>("/api/free-tier/summary", "free tier summary request failed")
      .then((payload) => {
        if (!active) return;
        setSummary(payload);
        setSummaryLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSummaryFailed(true);
        setSummaryLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [revision]);

  const placeholder = "--";
  // Show the public documented free-tier allowance again (the catalog headline),
  // not only the connected numeric subset: keyless/unlimited connected providers
  // have no countable row and used to collapse this card to 0. Local usage stays
  // honest — remaining is the catalog allowance minus this month's recorded usage.
  const availableRemaining = summary?.remaining ?? null;
  const availableUsed = summary?.usedThisMonth ?? null;
  const availableValue = summary
    ? availableRemaining !== null
      ? availableRemaining
      : summary.realTokens
    : null;
  const availableTotal = summary
    ? availableUsed !== null && availableValue !== null
      ? Math.max(summary.realTokens, availableValue + availableUsed)
      : summary.realTokens
    : null;
  const availablePercent =
    summary && availableTotal !== null && availableTotal > 0 && availableValue !== null
      ? Math.min(100, Math.max(0, (availableValue / availableTotal) * 100))
      : null;
  const unlimitedProviderCount = summary?.uncappedProviders?.length ?? null;
  const connectedUnlimitedCount = summary?.connectedUnlimitedProviders?.length ?? null;

  return (
    <section
      className="flex flex-col gap-2.5"
      aria-label={t("tokenStatsTitle")}
      data-testid="token-stats-section"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm text-text-main">
            <ShinyText>{t("tokenStatsTitle")}</ShinyText>
          </h2>
          <p className="text-2xs text-text-muted">{t("tokenStatsSubtitle")}</p>
        </div>
        {failed || summaryFailed ? (
          <Button variant="outline" size="sm" onClick={retry} data-testid="token-stats-retry">
            {t("tokenStatsRetry")}
          </Button>
        ) : null}
      </div>

      {failed && !stats ? (
        <p className="text-xs text-error" role="alert">
          {t("tokenStatsFailed")}
        </p>
      ) : null}

      <SpotlightCard
        className="kr-glass-card flex flex-col gap-2 rounded-xl p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        data-testid="token-stat-available"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon name="account_balance_wallet" size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-text-main">{t("tokenStatsAvailable")}</div>
            <div className="text-2xs leading-4 text-text-muted">
              {summary
                ? availableRemaining !== null &&
                  availableUsed !== null &&
                  availableTotal !== null &&
                  availableTotal > 0
                  ? t("tokenStatsAvailableRemaining", {
                      used: formatKernelTokens(availableUsed),
                      total: formatKernelTokens(availableTotal),
                    })
                  : t("tokenStatsAvailableMonthly")
                : summaryLoading
                  ? t("tokenStatsLoading")
                  : t("tokenStatsAvailableFailed")}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1 sm:items-end">
          <GradientText className="block truncate text-2xl font-semibold tabular-nums">
            <span
              title={availableValue !== null ? formatKernelTokensExact(availableValue) : undefined}
            >
              {availableValue !== null ? formatKernelTokens(availableValue) : placeholder}
            </span>
          </GradientText>
          {summary ? (
            <span
              className="text-2xs leading-4 text-text-muted"
              data-testid="token-stats-allowance-note"
            >
              {t("tokenStatsAvailableNote")}
              {unlimitedProviderCount !== null
                ? ` · ${t("tokenStatsUnlimitedProviders", { count: unlimitedProviderCount })}`
                : ""}
              {connectedUnlimitedCount !== null && connectedUnlimitedCount > 0
                ? ` · ${t("tokenStatsConnectedUnlimitedProviders", { count: connectedUnlimitedCount })}`
                : ""}
            </span>
          ) : null}
        </div>
        {availablePercent !== null ? (
          <div
            role="progressbar"
            aria-label={t("tokenStatsAvailable")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(availablePercent)}
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted/30 sm:basis-full"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${availablePercent}%` }}
            />
          </div>
        ) : null}
      </SpotlightCard>

      <Reveal className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <TokenCard
          icon="toll"
          title={t("tokenStatsLifetime")}
          value={stats ? formatKernelTokens(stats.lifetime.total) : placeholder}
          exactValue={stats ? formatKernelTokensExact(stats.lifetime.total) : undefined}
          subtitle={
            stats
              ? `${formatKernelTokens(stats.lifetime.confirmed)} ${t("tokenStatsConfirmed").toLowerCase()} · ${formatKernelTokens(stats.lifetime.estimated)} ${t("tokenStatsEstimated").toLowerCase()}`
              : loading
                ? t("tokenStatsLoading")
                : placeholder
          }
          footer={stats ? requestLabel(t, stats.lifetime.requests) : undefined}
          testId="token-stat-lifetime"
        />
        <TokenCard
          icon="today"
          title={t("tokenStatsToday")}
          value={stats ? formatKernelTokens(stats.today.total) : placeholder}
          exactValue={stats ? formatKernelTokensExact(stats.today.total) : undefined}
          subtitle={stats ? requestLabel(t, stats.today.requests) : placeholder}
          testId="token-stat-today"
        />
        <TokenCard
          icon="date_range"
          title={t("tokenStatsLast7Days")}
          value={stats ? formatKernelTokens(stats.last7Days.total) : placeholder}
          exactValue={stats ? formatKernelTokensExact(stats.last7Days.total) : undefined}
          subtitle={stats ? requestLabel(t, stats.last7Days.requests) : placeholder}
          testId="token-stat-7d"
        />
        <TokenCard
          icon="schedule"
          title={t("tokenStatsLast30Days")}
          value={stats ? formatKernelTokens(stats.last30Days.total) : placeholder}
          exactValue={stats ? formatKernelTokensExact(stats.last30Days.total) : undefined}
          subtitle={stats ? requestLabel(t, stats.last30Days.requests) : placeholder}
          testId="token-stat-30d"
        />
        <TokenCard
          icon="verified"
          title={t("tokenStatsConfirmed")}
          value={stats ? formatKernelTokens(stats.lifetime.confirmed) : placeholder}
          exactValue={stats ? formatKernelTokensExact(stats.lifetime.confirmed) : undefined}
          subtitle={
            stats
              ? `${t("tokenStatsEstimated")}: ${formatKernelTokens(stats.lifetime.estimated)}`
              : placeholder
          }
          footer={t("tokenStatsBasis")}
          testId="token-stat-confirmed"
        />
        <TokenCard
          icon="local_fire_department"
          title={t("tokenStatsMilestone")}
          value={stats ? `${stats.milestone.percent.toFixed(4)}%` : placeholder}
          subtitle={
            stats
              ? t("tokenStatsMilestoneProgress", {
                  consumed: formatKernelTokens(stats.milestone.consumed),
                  target: formatKernelTokens(stats.milestone.target),
                  percent: stats.milestone.percent.toFixed(4),
                })
              : placeholder
          }
          footer={stats ? t("tokenStatsMilestoneNote") : undefined}
          testId="token-stat-milestone"
        >
          {stats ? (
            <div
              role="progressbar"
              aria-label={t("tokenStatsMilestone")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, stats.milestone.percent))}
              className="h-1.5 w-full overflow-hidden rounded-full bg-muted/30"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.min(100, Math.max(0, stats.milestone.percent))}%` }}
              />
            </div>
          ) : null}
        </TokenCard>
      </Reveal>
    </section>
  );
}
