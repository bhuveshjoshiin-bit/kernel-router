"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { SpotlightCard } from "@/shared/components/reactbits";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { Badge, Button, Checkbox, Icon, Select } from "@/shared/components";
import { resolveModelValidationLevels } from "@/shared/utils/modelValidationLevels";
import CatalogTestBadge from "./CatalogTestBadge";
import { CatalogTableFooter } from "./CatalogTableParts";
import type { CatalogTestResult } from "./catalogTestStorage";
import { getModelTestKey } from "./catalogTestStorage";
import {
  getModelAvailability,
  getModelIntegration,
  isModelFree,
  type CatalogModelRow,
  type CatalogSortDirection,
  type CatalogSortField,
} from "./modelCatalogUtils";

type ProviderHealth = "healthy" | "degraded" | "down";

type ModelCatalogCardLabels = {
  provider: string;
  model: string;
  type: string;
  capabilities: string;
  context: string;
  output: string;
  flags: string;
  custom: string;
  free: string;
};

function formatCount(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function formatOptionalCount(value: number | undefined): string {
  return typeof value === "number" ? formatCount(value) : "—";
}

function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll(/[_-]+/g, " ")
    .replace(/^\w/, (first) => first.toUpperCase());
}

function capabilityLabels(model: CatalogModelRow): string[] {
  const labels = Object.entries(model.capabilities ?? {}).flatMap(([key, value]) => {
    if (value === true) return [humanize(key)];
    if (Array.isArray(value)) {
      return value.filter((entry): entry is string => typeof entry === "string");
    }
    return [];
  });
  for (const modality of model.input_modalities ?? []) labels.push(`Input: ${humanize(modality)}`);
  for (const modality of model.output_modalities ?? [])
    labels.push(`Output: ${humanize(modality)}`);
  return [...new Set(labels)];
}

function validationBadgeVariant(status: string): "success" | "warning" | "error" | "default" {
  if (status === "ok" || status === "available") return "success";
  if (status === "degraded" || status === "hidden" || status === "slow") return "warning";
  if (status === "down" || status === "unavailable" || status === "error") return "error";
  return "default";
}

function validationStatusLabel(t: ReturnType<typeof useTranslations>, status: string): string {
  switch (status) {
    case "ok":
      return t("levelOk");
    case "degraded":
      return t("degraded");
    case "down":
      return t("down");
    case "available":
      return t("available");
    case "hidden":
      return t("hiddenBadge");
    case "unavailable":
      return t("unavailable");
    case "untested":
      return t("untested");
    case "slow":
      return t("statusSlow");
    case "error":
      return t("statusError");
    default:
      return t("levelUnknown");
  }
}

function ModelCard({
  model,
  labels,
  selectedIds,
  testResults,
  activeTestingKeys,
  providerHealthMap,
  providerCount,
  onToggleSelect,
  renderKeyAccess,
  onTestModel,
  bulkRunning,
  onToggleVisibility,
  visibilityBusy,
}: {
  model: CatalogModelRow;
  labels: ModelCatalogCardLabels;
  selectedIds: Set<string>;
  testResults: Record<string, CatalogTestResult>;
  activeTestingKeys: ReadonlySet<string>;
  providerHealthMap: Record<string, ProviderHealth>;
  providerCount: number;
  onToggleSelect?: (id: string) => void;
  renderKeyAccess?: (model: CatalogModelRow) => ReactNode;
  onTestModel?: (providerId: string, modelId: string) => void;
  bulkRunning: boolean;
  onToggleVisibility?: (model: CatalogModelRow) => void;
  visibilityBusy: boolean;
}) {
  const t = useTranslations("modelCatalog");
  const [expanded, setExpanded] = useState(false);
  const rowId = `${model.providerId}:${model.id}`;
  const isSelected = selectedIds.has(rowId);
  const testKey = getModelTestKey(model.providerId, model.id);
  const isTesting = activeTestingKeys.has(testKey);
  const result = testResults[testKey];
  const capabilities = capabilityLabels(model);
  const hidden = model.hidden === true;
  const free = isModelFree(model);
  const integration = getModelIntegration(model);
  const availability = getModelAvailability(model, providerHealthMap);
  const levels = resolveModelValidationLevels({
    providerHealth: providerHealthMap[model.providerId],
    hidden: model.hidden,
    testResult: result,
  });
  const detailsId = `model-details-${model.providerId}-${model.id}`.replaceAll(
    /[^a-zA-Z0-9_-]/g,
    "-"
  );

  return (
    <SpotlightCard
      as="article"
      data-testid={`model-card-${model.id}`}
      className={`kr-catalog-card group relative flex min-w-0 flex-col rounded-lg transition-colors ${
        isSelected ? "border-primary/60" : ""
      } ${hidden ? "opacity-70" : ""}`}
    >
      {onToggleSelect && (
        <div className="absolute left-2 top-2 z-10 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
          <Checkbox
            checked={isSelected}
            onChange={() => onToggleSelect(rowId)}
            aria-label={t("selectModel", { name: model.name })}
          />
        </div>
      )}

      {/* kit-exception: full-card expand tile with provider icon + pills layout */}
      <button
        type="button"
        className="flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((value) => !value)}
        data-testid={`expand-model-${model.id}`}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-white/[0.06] bg-black/45">
          <ProviderIcon providerId={model.providerId} size={24} type="color" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-text-main">
              {model.name}
            </span>
            <Icon
              name={expanded ? "expand_less" : "expand_more"}
              size={16}
              className="shrink-0 text-text-muted/60"
            />
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-1">
            <span
              className="inline-flex max-w-full items-center truncate rounded-full border border-border/60 bg-bg-subtle/80 px-2 py-0.5 text-[10.5px] leading-4 text-text-muted"
              data-testid={`provider-count-${model.id}`}
            >
              {providerCount > 1
                ? t("availableOnProviderCount", { count: providerCount })
                : t("availableOnProviderSingle")}
            </span>
            {free && (
              <Badge size="sm" variant="success">
                {labels.free || t("free")}
              </Badge>
            )}
            {model.custom === true && (
              <Badge size="sm" variant="info">
                {labels.custom || t("custom")}
              </Badge>
            )}
            {hidden && (
              <Badge size="sm" variant="warning">
                {t("hiddenBadge")}
              </Badge>
            )}
          </span>
        </span>
      </button>

      <div className="flex max-h-0 flex-wrap items-center justify-between gap-1 overflow-hidden px-2.5 opacity-0 transition-all group-hover:max-h-16 group-hover:pb-2.5 group-hover:opacity-100 group-focus-within:max-h-16 group-focus-within:pb-2.5 group-focus-within:opacity-100 max-sm:max-h-16 max-sm:pb-2.5 max-sm:opacity-100">
        <div className="flex flex-wrap items-center gap-1">
          {onToggleVisibility && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              role="switch"
              aria-checked={!hidden}
              aria-label={
                hidden ? t("showModel", { name: model.name }) : t("hideModel", { name: model.name })
              }
              title={
                hidden ? t("showModel", { name: model.name }) : t("hideModel", { name: model.name })
              }
              disabled={visibilityBusy || !model.visibility}
              onClick={() => onToggleVisibility(model)}
              data-testid={`toggle-visibility-${model.id}`}
              tone="muted"
            >
              <Icon
                name={hidden ? "visibility_off" : "visibility"}
                size={17}
                className={hidden ? undefined : "text-primary"}
              />
            </Button>
          )}
          {renderKeyAccess?.(model)}
        </div>
        {onTestModel && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isTesting || bulkRunning}
            onClick={() => onTestModel(model.providerId, model.id)}
            data-testid={`test-model-${model.id}`}
            aria-label={t("test")}
            title={t("test")}
          >
            <Icon name="play_arrow" size={15} />
            {t("test")}
          </Button>
        )}
      </div>

      {expanded && (
        <div
          id={detailsId}
          className="flex flex-col gap-2.5 border-t border-border/50 bg-black/25 p-3 text-xs text-text-muted"
        >
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border/50 bg-bg-subtle/40 p-2 text-2xs">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="uppercase tracking-wide text-text-muted">
                {t("levelConnection")}
              </span>
              <Badge size="sm" variant={validationBadgeVariant(levels.connection.status)}>
                {validationStatusLabel(t, levels.connection.status)}
              </Badge>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="uppercase tracking-wide text-text-muted">
                {t("levelAvailability")}
              </span>
              <Badge
                size="sm"
                variant={validationBadgeVariant(
                  availability === levels.availability.status
                    ? levels.availability.status
                    : availability
                )}
              >
                {validationStatusLabel(t, levels.availability.status)}
              </Badge>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="uppercase tracking-wide text-text-muted">{t("levelInference")}</span>
              <CatalogTestBadge result={result} loading={isTesting} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            <span>
              <strong className="text-text-main">{labels.provider}:</strong> {model.provider} (
              {model.providerId})
            </span>
            <span>
              <strong className="text-text-main">{labels.type}:</strong> {humanize(model.type)}
              {model.subtype ? ` / ${humanize(model.subtype)}` : ""}
            </span>
            <span>
              <strong className="text-text-main">{labels.context}:</strong>{" "}
              {formatOptionalCount(model.context_length)}
            </span>
            <span>
              <strong className="text-text-main">{labels.output}:</strong>{" "}
              {formatOptionalCount(model.max_output_tokens)}
            </span>
            <span>
              <strong className="text-text-main">{t("integration")}:</strong>{" "}
              {integration === "custom" ? t("customIntegration") : t("builtInLabel")}
            </span>
          </div>
          {capabilities.length > 0 && (
            <div>
              <strong className="text-text-main">{labels.capabilities}:</strong>{" "}
              {capabilities.join(", ")}
            </div>
          )}
          {(model.input_modalities?.length || model.output_modalities?.length) && (
            <div>
              <strong className="text-text-main">{t("modalities")}:</strong>{" "}
              {[
                ...(model.input_modalities ?? []).map((value) => `in:${humanize(value)}`),
                ...(model.output_modalities ?? []).map((value) => `out:${humanize(value)}`),
              ].join(", ")}
            </div>
          )}
          {model.supported_endpoints && model.supported_endpoints.length > 0 && (
            <div>
              <strong className="text-text-main">{t("endpoints")}:</strong>{" "}
              {model.supported_endpoints.join(", ")}
            </div>
          )}
          {model.visibility && (
            <div className="text-text-muted/80">
              {t("visibleColumn")}: {model.visibility.targets.length} target(s)
            </div>
          )}
        </div>
      )}
    </SpotlightCard>
  );
}

interface ModelCatalogCardsProps {
  rows: CatalogModelRow[];
  labels: ModelCatalogCardLabels;
  sortField: CatalogSortField;
  sortDirection: CatalogSortDirection;
  onSort: (field: CatalogSortField) => void;
  page: number;
  pageCount: number;
  startIndex: number;
  totalCount: number;
  loading: boolean;
  error: boolean;
  onPrevious: () => void;
  onNext: () => void;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
  testResults?: Record<string, CatalogTestResult>;
  activeTestingKeys?: ReadonlySet<string>;
  renderKeyAccess?: (model: CatalogModelRow) => ReactNode;
  onTestModel?: (providerId: string, modelId: string) => void;
  providerHealthMap?: Record<string, ProviderHealth>;
  providerAvailability?: Record<string, number>;
  bulkRunning?: boolean;
  onToggleVisibility?: (model: CatalogModelRow) => void;
  visibilityBusy?: boolean;
}

export default function ModelCatalogCards({
  rows,
  labels,
  sortField,
  sortDirection,
  onSort,
  page,
  pageCount,
  startIndex,
  totalCount,
  loading,
  error,
  onPrevious,
  onNext,
  selectedIds = new Set(),
  onToggleSelect,
  onToggleSelectAll,
  testResults = {},
  activeTestingKeys = new Set<string>(),
  renderKeyAccess,
  onTestModel,
  providerHealthMap = {},
  providerAvailability = {},
  bulkRunning = false,
  onToggleVisibility,
  visibilityBusy = false,
}: ModelCatalogCardsProps) {
  const t = useTranslations("modelCatalog");
  const firstResult = startIndex + 1;
  const lastResult = startIndex + rows.length;

  const rowIds = rows.map((r) => `${r.providerId}:${r.id}`);
  const allOnPageSelected = rowIds.length > 0 && rowIds.every((id) => selectedIds.has(id));
  const someOnPageSelected = rowIds.some((id) => selectedIds.has(id)) && !allOnPageSelected;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2">
        {onToggleSelectAll ? (
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <Checkbox
              checked={allOnPageSelected}
              indeterminate={someOnPageSelected}
              onChange={onToggleSelectAll}
              aria-label={t("selectAllModels")}
            />
            {t("selectPage")}
          </label>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            {t("sortBy")}
            <Select
              native
              compact
              value={sortField}
              onChange={(event) => onSort(event.target.value as CatalogSortField)}
              aria-label={t("sortBy")}
              selectClassName="w-auto"
              options={[
                { value: "provider", label: labels.provider || t("provider") },
                { value: "id", label: labels.model || t("model") },
                { value: "type", label: labels.type || t("type") },
                { value: "context_length", label: labels.context || t("context") },
                { value: "max_output_tokens", label: labels.output || t("output") },
              ]}
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSort(sortField)}
            aria-label={t("sortDirection")}
            title={sortDirection === "asc" ? t("sortAscending") : t("sortDescending")}
          >
            <Icon name={sortDirection === "asc" ? "arrow_upward" : "arrow_downward"} size={15} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((model) => (
          <ModelCard
            key={`${model.providerId}:${model.id}`}
            model={model}
            labels={labels}
            selectedIds={selectedIds}
            testResults={testResults}
            activeTestingKeys={activeTestingKeys}
            providerHealthMap={providerHealthMap}
            providerCount={Math.max(1, providerAvailability[model.id] ?? 1)}
            onToggleSelect={onToggleSelect}
            renderKeyAccess={renderKeyAccess}
            onTestModel={onTestModel}
            bulkRunning={bulkRunning}
            onToggleVisibility={onToggleVisibility}
            visibilityBusy={visibilityBusy}
          />
        ))}
      </div>

      <CatalogTableFooter page={page} pageCount={pageCount} onPrevious={onPrevious} onNext={onNext}>
        {t("showingModels", {
          first: formatCount(firstResult),
          last: formatCount(lastResult),
          total: formatCount(totalCount),
        })}
        {loading && <span className="ml-2">{t("refreshing")}</span>}
        {error && <span className="ml-2 text-error">{t("refreshFailed")}</span>}
      </CatalogTableFooter>
    </>
  );
}
