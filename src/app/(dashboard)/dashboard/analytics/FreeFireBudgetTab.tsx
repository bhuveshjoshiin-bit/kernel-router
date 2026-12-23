"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Progress } from "@omniroute/ui-kit/progress";
import { Button, Card } from "@/shared/components";
import { Reveal, SpotlightCard } from "@/shared/components/reactbits";
import Icon from "@/shared/components/Icon";
import {
  formatKernelTokens,
  formatKernelTokensExact,
  type KernelTokenStats,
} from "@/shared/types/kernelTokenStats";

type TokenWindow = {
  total: number;
  confirmed: number;
  estimated: number;
  requests: number;
};

function requestCountLabel(
  t: ReturnType<typeof useTranslations<"analytics">>,
  count: number
): string {
  return count === 1
    ? t("freeFireBudgetRequestSingle", { count })
    : t("freeFireBudgetRequestsCount", { count });
}

function formatGeneratedAt(value: string): string {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  return new Date(parsed).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function SummaryTile({
  label,
  value,
  exactValue,
  hint,
  testId,
}: {
  label: string;
  value: string;
  exactValue?: string;
  hint?: string;
  testId: string;
}) {
  return (
    <SpotlightCard
      className="kr-glass-card flex min-w-0 flex-col gap-1 rounded-xl p-3.5"
      data-testid={testId}
    >
      <span className="ci-eyebrow" data-size="2xs" data-weight="medium">
        {label}
      </span>
      <span
        className="truncate text-lg font-semibold tabular-nums text-text-main"
        title={exactValue ?? value}
      >
        {value}
      </span>
      {hint ? <span className="text-2xs leading-4 text-text-muted">{hint}</span> : null}
    </SpotlightCard>
  );
}

function BreakdownRow({ label, value, testId }: { label: string; value: number; testId: string }) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-b border-border/50 py-2 last:border-b-0"
      data-testid={testId}
    >
      <span className="text-xs text-text-muted">{label}</span>
      <span
        className="text-xs font-medium tabular-nums text-text-main"
        title={formatKernelTokensExact(value)}
      >
        {formatKernelTokens(value)}
      </span>
    </div>
  );
}

function WindowSplit({ totals }: { totals: TokenWindow }) {
  const total = Math.max(0, totals.total);
  const confirmedPercent = total > 0 ? (totals.confirmed / total) * 100 : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/30">
      <div
        className="h-full bg-success"
        style={{ width: `${Math.min(100, Math.max(0, confirmedPercent))}%` }}
      />
    </div>
  );
}

export default function FreeFireBudgetTab() {
  const t = useTranslations("analytics");
  const [stats, setStats] = useState<KernelTokenStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch("/api/system/token-stats", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("token stats request failed");
        return (await response.json()) as KernelTokenStats;
      })
      .then((payload) => {
        if (!active) return;
        setStats(payload);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const dailyMax = useMemo(
    () => Math.max(1, ...(stats?.daily ?? []).map((day) => day.total)),
    [stats]
  );
  const providers = stats?.providers ?? [];
  const models = stats?.models ?? [];

  if (!stats && loading) {
    return (
      <div
        className="kr-glass-card rounded-xl p-5 text-sm text-text-muted"
        role="status"
        data-testid="free-fire-budget-loading"
      >
        {t("freeFireBudgetLoading")}
      </div>
    );
  }

  if (!stats) {
    return (
      <div
        className="kr-glass-card flex flex-col items-start gap-3 rounded-xl p-5"
        role="alert"
        data-testid="free-fire-budget-error"
      >
        <p className="text-sm text-error">{t("freeFireBudgetFailed")}</p>
        <Button variant="outline" size="sm" onClick={reload} data-testid="free-fire-budget-retry">
          {t("freeFireBudgetRetry")}
        </Button>
      </div>
    );
  }

  const milestoneClamped = Math.min(100, Math.max(0, stats.milestone.percent));

  return (
    <Reveal className="flex flex-col gap-4" data-testid="free-fire-budget-tab">
      <section className="kr-glass-card flex flex-col gap-3 rounded-xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="ci-heading" data-size="md">
              {t("freeFireBudgetTitle")}
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-text-muted">
              {t("freeFireBudgetSubtitle")}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
            data-testid="free-fire-budget-refresh"
          >
            <Icon name="autorenew" size={14} />
            {t("freeFireBudgetRefresh")}
          </Button>
        </div>

        <Card.Section className="flex flex-col" data-testid="free-fire-budget-milestone">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="ci-heading flex items-center gap-2" data-size="sm">
                <Icon name="local_fire_department" size={17} className="text-primary" />
                {t("freeFireBudgetMilestoneTitle")}
              </h3>
              <p className="mt-1 text-xs text-text-muted">
                {t("freeFireBudgetMilestoneProgress", {
                  consumed: formatKernelTokens(stats.milestone.consumed),
                  target: formatKernelTokens(stats.milestone.target),
                })}
              </p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-semibold tabular-nums text-text-main">
                {stats.milestone.percent.toFixed(4)}%
              </span>
              <span className="block text-2xs text-text-muted">
                {t("freeFireBudgetMilestoneRemaining", {
                  remaining: formatKernelTokens(stats.milestone.remaining),
                })}
              </span>
            </div>
          </div>
          <Progress
            className="mt-3"
            aria-label={t("freeFireBudgetMilestoneTitle")}
            value={milestoneClamped}
            max={100}
            size="sm"
            animate={false}
          />
          <p className="mt-2 text-2xs leading-4 text-text-muted">
            {t("freeFireBudgetMilestoneNote")}
          </p>
        </Card.Section>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <SummaryTile
          label={t("freeFireBudgetRecorded")}
          value={formatKernelTokens(stats.lifetime.total)}
          exactValue={formatKernelTokensExact(stats.lifetime.total)}
          hint={requestCountLabel(t, stats.lifetime.requests)}
          testId="free-fire-budget-lifetime"
        />
        <SummaryTile
          label={t("freeFireBudgetConfirmed")}
          value={formatKernelTokens(stats.lifetime.confirmed)}
          exactValue={formatKernelTokensExact(stats.lifetime.confirmed)}
          hint={t("freeFireBudgetConfirmedHint")}
          testId="free-fire-budget-confirmed"
        />
        <SummaryTile
          label={t("freeFireBudgetEstimated")}
          value={formatKernelTokens(stats.lifetime.estimated)}
          exactValue={formatKernelTokensExact(stats.lifetime.estimated)}
          hint={t("freeFireBudgetEstimatedHint")}
          testId="free-fire-budget-estimated"
        />
        <SummaryTile
          label={t("freeFireBudgetToday")}
          value={formatKernelTokens(stats.today.total)}
          exactValue={formatKernelTokensExact(stats.today.total)}
          hint={requestCountLabel(t, stats.today.requests)}
          testId="free-fire-budget-today"
        />
        <SummaryTile
          label={t("freeFireBudgetLast7Days")}
          value={formatKernelTokens(stats.last7Days.total)}
          exactValue={formatKernelTokensExact(stats.last7Days.total)}
          hint={requestCountLabel(t, stats.last7Days.requests)}
          testId="free-fire-budget-7d"
        />
        <SummaryTile
          label={t("freeFireBudgetLast30Days")}
          value={formatKernelTokens(stats.last30Days.total)}
          exactValue={formatKernelTokensExact(stats.last30Days.total)}
          hint={requestCountLabel(t, stats.last30Days.requests)}
          testId="free-fire-budget-30d"
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="kr-glass-card rounded-xl p-4" data-testid="free-fire-budget-breakdown">
          <h3 className="ci-heading" data-size="sm">
            {t("freeFireBudgetBreakdown")}
          </h3>
          <div className="mt-2">
            <BreakdownRow
              label={t("freeFireBudgetInput")}
              value={stats.lifetime.input}
              testId="free-fire-budget-input"
            />
            <BreakdownRow
              label={t("freeFireBudgetOutput")}
              value={stats.lifetime.output}
              testId="free-fire-budget-output"
            />
            <BreakdownRow
              label={t("freeFireBudgetCacheRead")}
              value={stats.lifetime.cacheRead}
              testId="free-fire-budget-cache-read"
            />
            <BreakdownRow
              label={t("freeFireBudgetCacheCreation")}
              value={stats.lifetime.cacheCreation}
              testId="free-fire-budget-cache-creation"
            />
            <BreakdownRow
              label={t("freeFireBudgetReasoning")}
              value={stats.lifetime.reasoning}
              testId="free-fire-budget-reasoning"
            />
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <div>
              <div className="mb-1 flex justify-between text-2xs text-text-muted">
                <span>{t("freeFireBudgetConfirmed")}</span>
                <span>{t("freeFireBudgetEstimated")}</span>
              </div>
              <WindowSplit totals={stats.lifetime} />
              <div className="mt-1 flex justify-between text-2xs tabular-nums text-text-main">
                <span>{formatKernelTokens(stats.lifetime.confirmed)}</span>
                <span>{formatKernelTokens(stats.lifetime.estimated)}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="kr-glass-card rounded-xl p-4" data-testid="free-fire-budget-daily">
          <h3 className="ci-heading" data-size="sm">
            {t("freeFireBudgetDaily")}
          </h3>
          <div className="mt-3 flex h-28 items-end gap-1">
            {stats.daily.map((day) => {
              const height =
                day.total > 0 ? Math.max(4, Math.round((day.total / dailyMax) * 100)) : 2;
              return (
                <div
                  key={day.date}
                  className="flex h-full min-w-0 flex-1 flex-col justify-end"
                  title={t("freeFireBudgetDailyLabel", {
                    date: day.date,
                    total: formatKernelTokensExact(day.total),
                    requests: day.requests,
                  })}
                >
                  <div
                    className={`w-full rounded-t-sm ${day.estimated > day.confirmed ? "bg-warning/70" : "bg-primary/80"}`}
                    style={{ height: `${height}%` }}
                  />
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-2xs text-text-muted">
            {t("freeFireBudgetGeneratedAt", { time: formatGeneratedAt(stats.generatedAt) })}
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section
          className="kr-glass-card overflow-hidden rounded-xl"
          data-testid="free-fire-budget-providers"
        >
          <h3 className="ci-heading border-b border-border px-4 py-3" data-size="sm">
            {t("freeFireBudgetProviders")}
          </h3>
          {providers.length === 0 ? (
            <p className="px-4 py-6 text-xs text-text-muted">{t("freeFireBudgetEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <div role="table" className="w-full text-left text-xs">
                <div role="rowgroup" className="ci-eyebrow">
                  <div role="row" className="flex items-center">
                    <div role="columnheader" className="flex-1 px-4 py-2 font-medium">
                      {t("freeFireBudgetTableProvider")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetRecorded")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetConfirmed")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetEstimated")}
                    </div>
                    <div role="columnheader" className="w-20 px-4 py-2 text-right font-medium">
                      {t("freeFireBudgetRequests")}
                    </div>
                  </div>
                </div>
                <div role="rowgroup">
                  {providers.slice(0, 12).map((row) => (
                    <div
                      key={row.provider}
                      role="row"
                      className="flex items-center border-t border-border/50"
                    >
                      <div
                        role="cell"
                        className="min-w-0 flex-1 truncate px-4 py-2 text-text-main"
                        title={row.provider}
                      >
                        {row.provider}
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-text-main"
                      >
                        {formatKernelTokens(row.total)}
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-success"
                      >
                        {formatKernelTokens(row.confirmed)}
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-warning"
                      >
                        {formatKernelTokens(row.estimated)}
                      </div>
                      <div
                        role="cell"
                        className="w-20 px-4 py-2 text-right tabular-nums text-text-muted"
                      >
                        {row.requests}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        <section
          className="kr-glass-card overflow-hidden rounded-xl"
          data-testid="free-fire-budget-models"
        >
          <h3 className="ci-heading border-b border-border px-4 py-3" data-size="sm">
            {t("freeFireBudgetModels")}
          </h3>
          {models.length === 0 ? (
            <p className="px-4 py-6 text-xs text-text-muted">{t("freeFireBudgetEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <div role="table" className="w-full text-left text-xs">
                <div role="rowgroup" className="ci-eyebrow">
                  <div role="row" className="flex items-center">
                    <div role="columnheader" className="flex-1 px-4 py-2 font-medium">
                      {t("freeFireBudgetTableModel")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetRecorded")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetConfirmed")}
                    </div>
                    <div role="columnheader" className="w-24 px-3 py-2 text-right font-medium">
                      {t("freeFireBudgetEstimated")}
                    </div>
                    <div role="columnheader" className="w-20 px-4 py-2 text-right font-medium">
                      {t("freeFireBudgetRequests")}
                    </div>
                  </div>
                </div>
                <div role="rowgroup">
                  {models.slice(0, 12).map((row) => (
                    <div
                      key={`${row.provider}:${row.model}`}
                      role="row"
                      className="flex items-center border-t border-border/50"
                    >
                      <div role="cell" className="min-w-0 flex-1 px-4 py-2">
                        <span className="block truncate text-text-main" title={row.model}>
                          {row.model}
                        </span>
                        <span
                          className="block truncate text-2xs text-text-muted"
                          title={row.provider}
                        >
                          {row.provider}
                        </span>
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-text-main"
                      >
                        {formatKernelTokens(row.total)}
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-success"
                      >
                        {formatKernelTokens(row.confirmed)}
                      </div>
                      <div
                        role="cell"
                        className="w-24 px-3 py-2 text-right tabular-nums text-warning"
                      >
                        {formatKernelTokens(row.estimated)}
                      </div>
                      <div
                        role="cell"
                        className="w-20 px-4 py-2 text-right tabular-nums text-text-muted"
                      >
                        {row.requests}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </Reveal>
  );
}
