"use client";

import { useMemo, useState } from "react";
import {
  AlignJustify,
  Archive,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Rows3,
  RotateCcw,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { CategoryTag, StatusPill } from "@/components/badges";
import { EmptyState } from "@/components/app/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { DedupeDialog } from "@/components/board/dedupe-dialog";
import { AssignTeammateDialog } from "@/components/board/assign-teammate-dialog";
import { useStore } from "@/lib/store";
import {
  findDuplicateGroups,
  isBulkApprovable,
  isRecentlyDone,
  visibleTasks,
} from "@/lib/filters";
import { PRIORITY_META, RISK_META } from "@/lib/constants";
import { cn } from "@/lib/cn";
import type { Task } from "@/lib/types";

type Bucket = "needs" | "progress" | "done";

const BUCKET_LABEL: Record<Bucket, string> = {
  needs: "Needs you",
  progress: "In progress",
  done: "Recently completed",
};

function timeAgo(iso: string, now: number): string {
  const d = new Date(iso).getTime();
  if (!Number.isFinite(d)) return "";
  const s = Math.max(0, Math.round((now - d) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const dd = Math.round(h / 24);
  if (dd < 7) return `${dd}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function TableView() {
  const {
    state,
    filters,
    setFilters,
    selectTask,
    approve,
    reject,
    bulkApproveTasks,
    bulkRejectTasks,
    bulkArchiveTasks,
    bulkDeleteTasks,
  } = useStore();
  const now = Date.now();

  const [bucket, setBucket] = useState<Bucket>("needs");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [dedupeOpen, setDedupeOpen] = useState(false);
  const [assignTask, setAssignTask] = useState<Task | null>(null);

  const visible = useMemo(
    () => (state ? visibleTasks(state.tasks, filters, now) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, filters],
  );
  const agentById = useMemo(
    () => new Map((state?.agents ?? []).map((a) => [a.id, a] as const)),
    [state],
  );
  const dupeGroups = useMemo(() => (state ? findDuplicateGroups(state.tasks) : []), [state]);
  const buckets = useMemo(() => {
    const b: Record<Bucket, Task[]> = { needs: [], progress: [], done: [] };
    for (const t of visible) {
      if (t.status === "ready" || t.status === "changes_requested") b.needs.push(t);
      else if (t.status === "new" || t.status === "agent_working" || t.status === "approved")
        b.progress.push(t);
      else if (t.status === "done" && isRecentlyDone(t, now)) b.done.push(t);
    }
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!state) return null;

  const dupeCount = dupeGroups.reduce((n, g) => n + g.duplicateIds.length, 0);
  const archivedView = filters.showArchived;
  const rows = archivedView ? visible : buckets[bucket];
  const rowIds = rows.map((t) => t.id);

  const selectedTasks = state.tasks.filter((t) => selected.has(t.id));
  const selectedIds = selectedTasks.map((t) => t.id);
  const eligibleCount = selectedTasks.filter((t) =>
    isBulkApprovable(t, state.integrations),
  ).length;

  const allChecked = rowIds.length > 0 && rowIds.every((id) => selected.has(id));
  const someChecked = rowIds.some((id) => selected.has(id));
  const compact = filters.density === "compact";

  const toggleSel = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (allChecked) rowIds.forEach((id) => n.delete(id));
      else rowIds.forEach((id) => n.add(id));
      return n;
    });
  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const clearSel = () => setSelected(new Set());
  const switchBucket = (b: Bucket) => {
    setBucket(b);
    clearSel();
  };

  const cellPad = compact ? "py-1.5" : "py-2.5";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
        {/* Control row: status buckets + dedupe + density */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {archivedView ? (
            <span className="text-[13px] font-semibold text-foreground">
              Archived tasks
              <span className="ml-2 text-[12px] font-normal text-muted-foreground">{rows.length}</span>
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              {(Object.keys(BUCKET_LABEL) as Bucket[]).map((b) => {
                const active = bucket === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => switchBucket(b)}
                    aria-selected={active}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors",
                      active
                        ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {BUCKET_LABEL[b]}
                    <span
                      className={cn(
                        "min-w-[20px] rounded-full px-1.5 py-px text-center text-[11px] font-bold tabular-nums",
                        active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {buckets[b].length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {dupeCount > 0 && (
              <button
                type="button"
                onClick={() => setDedupeOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[12.5px] font-semibold text-amber-700 transition-colors hover:bg-amber-100"
              >
                <Copy className="h-3.5 w-3.5" />
                Find duplicates
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                  {dupeCount}
                </span>
              </button>
            )}
            <Segmented
              size="sm"
              options={[
                {
                  value: "cozy",
                  label: (
                    <>
                      <Rows3 className="h-3.5 w-3.5" /> Comfortable
                    </>
                  ),
                  title: "Comfortable — show descriptions",
                },
                {
                  value: "compact",
                  label: (
                    <>
                      <AlignJustify className="h-3.5 w-3.5" /> Narrow
                    </>
                  ),
                  title: "Narrow — headline titles only",
                },
              ]}
              value={filters.density}
              onChange={(v) => setFilters({ density: v })}
            />
          </div>
        </div>

        {/* Table */}
        {rows.length === 0 ? (
          <EmptyState
            title={archivedView ? "No archived tasks" : `Nothing in "${BUCKET_LABEL[bucket]}"`}
            description={
              archivedView
                ? "Archived tasks show up here for review or restore."
                : bucket === "needs"
                  ? "You're all caught up — nothing is waiting on your approval."
                  : "Nothing here right now."
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="w-10 py-2 pl-3.5">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        className="h-4 w-4 cursor-pointer accent-[hsl(var(--primary))]"
                        checked={allChecked}
                        ref={(el) => {
                          if (el) el.indeterminate = someChecked && !allChecked;
                        }}
                        onChange={toggleAll}
                      />
                    </th>
                    <th className="px-3 py-2">Task</th>
                    <th className="px-3 py-2">Surfaced by</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Priority · Risk</th>
                    <th className="px-3 py-2">When</th>
                    <th className="w-[112px] px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const agent = agentById.get(t.agent_id);
                    const isSel = selected.has(t.id);
                    const isOpen = expanded.has(t.id);
                    const asset = t.assets[0];
                    return (
                      <RowFragment key={t.id}>
                        <tr
                          className={cn(
                            "group border-b border-border/60 transition-colors",
                            isSel ? "bg-primary/[0.04]" : "hover:bg-accent/50",
                          )}
                        >
                          <td className={cn("pl-3.5", cellPad)}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${t.title}`}
                              className="h-4 w-4 cursor-pointer accent-[hsl(var(--primary))]"
                              checked={isSel}
                              onChange={() => toggleSel(t.id)}
                            />
                          </td>
                          <td className={cn("max-w-[420px] px-3", cellPad)}>
                            <button
                              type="button"
                              onClick={() => toggleExpand(t.id)}
                              className="flex w-full items-start gap-2 text-left"
                            >
                              <ChevronRight
                                className={cn(
                                  "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform",
                                  isOpen && "rotate-90 text-muted-foreground",
                                )}
                              />
                              <span className="min-w-0">
                                <span className="flex items-center gap-2">
                                  <span className="truncate text-[13.5px] font-semibold text-foreground">
                                    {t.title}
                                  </span>
                                  <CategoryTag category={t.category} className="shrink-0" />
                                </span>
                                {!compact && t.description && (
                                  <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                                    {t.description}
                                  </span>
                                )}
                              </span>
                            </button>
                          </td>
                          <td className={cn("px-3", cellPad)}>
                            <span className="flex items-center gap-2 whitespace-nowrap">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border bg-muted text-[12px]">
                                {agent?.emoji ?? "🤖"}
                              </span>
                              <span className="truncate text-[12.5px] font-medium text-foreground/80">
                                {agent?.name ?? "Agent"}
                              </span>
                            </span>
                          </td>
                          <td className={cn("px-3", cellPad)}>
                            <StatusPill status={t.status} />
                          </td>
                          <td className={cn("px-3", cellPad)}>
                            <span className="flex items-center gap-2 whitespace-nowrap">
                              <span
                                className={cn(
                                  "text-[12px] font-medium",
                                  PRIORITY_META[t.priority].tag,
                                )}
                              >
                                {PRIORITY_META[t.priority].label}
                              </span>
                              <span
                                className={cn("h-2 w-2 rounded-full", RISK_META[t.risk_level].dot)}
                                title={RISK_META[t.risk_level].label}
                              />
                            </span>
                          </td>
                          <td className={cn("whitespace-nowrap px-3 text-[12px] text-muted-foreground tabular-nums", cellPad)}>
                            {timeAgo(bucket === "done" ? t.updated_at : t.created_at, now)}
                          </td>
                          <td className={cn("px-3", cellPad)}>
                            {t.status === "ready" ? (
                              <button
                                type="button"
                                onClick={() => approve(t.id)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-success/40 bg-success/10 px-2.5 py-1 text-[12px] font-semibold text-success transition-colors hover:bg-success/20"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                            ) : t.status === "done" && t.execution_status === "completed" ? (
                              <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
                                <Check className="h-3.5 w-3.5 text-success" />
                                Done
                              </span>
                            ) : null}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="border-b border-border/60 bg-muted/30">
                            <td />
                            <td colSpan={6} className="px-3 pb-4 pt-1">
                              <div className="grid gap-4 pl-6 md:grid-cols-[1fr_300px]">
                                <div className="min-w-0 space-y-3">
                                  <DetailBlock label="Description">{t.description}</DetailBlock>
                                  {t.rationale && (
                                    <DetailBlock label="Why Operator surfaced this">
                                      {t.rationale}
                                    </DetailBlock>
                                  )}
                                  {t.affected_systems.length > 0 && (
                                    <div>
                                      <DetailLabel>Systems it will touch</DetailLabel>
                                      <div className="mt-1 flex flex-wrap gap-1.5">
                                        {t.affected_systems.map((s) => (
                                          <span
                                            key={s}
                                            className="rounded-md border border-border bg-card px-2 py-0.5 text-[11.5px] font-medium text-foreground/80"
                                          >
                                            {s}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    {t.status === "ready" && (
                                      <button
                                        type="button"
                                        onClick={() => approve(t.id)}
                                        className="inline-flex items-center gap-1.5 rounded-md border border-success/40 bg-success/10 px-3 py-1.5 text-[12.5px] font-semibold text-success transition-colors hover:bg-success/20"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        Approve
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => selectTask(t.id)}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Request changes
                                    </button>
                                    {t.status !== "done" && (
                                      <button
                                        type="button"
                                        onClick={() => reject(t.id)}
                                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                        Reject
                                      </button>
                                    )}
                                    {t.status !== "done" && (
                                      <button
                                        type="button"
                                        onClick={() => setAssignTask(t)}
                                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
                                      >
                                        <UserPlus className="h-3.5 w-3.5" />
                                        Assign to teammate
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => selectTask(t.id)}
                                      className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium text-primary transition-colors hover:bg-primary/5"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      Open full card
                                    </button>
                                  </div>
                                </div>
                                {asset && (
                                  <div className="rounded-lg border border-border bg-card p-3">
                                    <DetailLabel>{asset.title || "Draft preview"}</DetailLabel>
                                    <p className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap text-[12px] leading-relaxed text-foreground/75">
                                      {asset.content}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </RowFragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="mt-3 text-[11.5px] text-muted-foreground">
          Click any row to expand the full card. Select rows to approve, reject, or clear in bulk.
        </p>
      </div>

      {/* Floating multi-select bar */}
      {selectedTasks.length > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 overflow-x-auto rounded-xl bg-foreground px-3 py-2 text-background shadow-xl">
          <span className="whitespace-nowrap px-1 text-[13px] font-semibold">
            {selectedTasks.length} selected
          </span>
          <span className="h-5 w-px shrink-0 bg-background/25" />
          <BulkBtn
            tone="go"
            disabled={eligibleCount === 0}
            title={
              eligibleCount === 0
                ? "None of the selected tasks are eligible (high-risk or need a connection)"
                : undefined
            }
            onClick={() => {
              bulkApproveTasks(selectedIds);
              clearSel();
            }}
          >
            <Check className="h-4 w-4" />
            Approve {eligibleCount}
          </BulkBtn>
          <BulkBtn
            onClick={() => {
              bulkRejectTasks(selectedIds);
              clearSel();
            }}
          >
            <X className="h-4 w-4" />
            Reject
          </BulkBtn>
          <span className="h-5 w-px shrink-0 bg-background/25" />
          <BulkBtn
            onClick={() => {
              bulkArchiveTasks(selectedIds);
              clearSel();
            }}
          >
            <Archive className="h-4 w-4" />
            Archive
          </BulkBtn>
          <BulkBtn
            tone="danger"
            onClick={() => {
              bulkDeleteTasks(selectedIds);
              clearSel();
            }}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </BulkBtn>
          <button
            type="button"
            onClick={clearSel}
            aria-label="Clear selection"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-background/80 transition-colors hover:bg-background/15 hover:text-background"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <DedupeDialog
        open={dedupeOpen}
        onClose={() => setDedupeOpen(false)}
        groups={dupeGroups}
        agentById={agentById}
        onResolve={(ids) => {
          bulkArchiveTasks(ids);
          setDedupeOpen(false);
        }}
      />

      {assignTask && (
        <AssignTeammateDialog open onClose={() => setAssignTask(null)} task={assignTask} />
      )}
    </div>
  );
}

/** A table needs a single element per row map entry; this groups the main row
 *  with its optional detail row without an extra DOM node. */
function RowFragment({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function DetailLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground/70">
      {children}
    </span>
  );
}

function DetailBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <DetailLabel>{label}</DetailLabel>
      <p className="mt-0.5 text-[13px] text-foreground/80">{children}</p>
    </div>
  );
}

function BulkBtn({
  children,
  onClick,
  disabled,
  title,
  tone = "default",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  tone?: "default" | "go" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45",
        tone === "go"
          ? "bg-success text-white hover:bg-success/90"
          : tone === "danger"
            ? "bg-background/10 text-background hover:bg-red-500 hover:text-white"
            : "bg-background/10 text-background hover:bg-background/20",
      )}
    >
      {children}
    </button>
  );
}
