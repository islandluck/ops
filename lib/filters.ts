import { PRIORITY_META, type SortKey } from "./constants";
import type { BoardFilters } from "./store";
import type { Category, Integration, Task, TaskStatus } from "./types";

const DAY = 24 * 60 * 60 * 1000;

export function matchesFilters(
  task: Task,
  f: BoardFilters,
  now: number,
): boolean {
  // Archived tasks are hidden from the board. The "Archived" view flips this to
  // show only archived tasks (for review / restore).
  if (f.showArchived) {
    if (!task.archived) return false;
  } else if (task.archived) {
    return false;
  }

  if (f.categories.length && !f.categories.includes(task.category)) return false;
  if (f.risks.length && !f.risks.includes(task.risk_level)) return false;
  if (f.agentId && task.agent_id !== f.agentId) return false;
  if (f.statuses && !f.statuses.includes(task.status)) return false;

  if (f.due !== "all") {
    const due = task.due_at ? new Date(task.due_at).getTime() : null;
    if (f.due === "none" && due !== null) return false;
    if (f.due === "overdue" && !(due !== null && due < now)) return false;
    if (f.due === "soon" && !(due !== null && due >= now && due - now < DAY))
      return false;
  }

  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    const hay = [
      task.title,
      task.description,
      task.rationale,
      task.category,
      ...task.affected_systems,
    ]
      .join(" ")
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function urgencyScore(task: Task, now: number): number {
  // Higher = more urgent. Overdue dominates, then soonest due, then priority.
  const pr = PRIORITY_META[task.priority].weight * 1000;
  if (!task.due_at) return pr;
  const diff = new Date(task.due_at).getTime() - now;
  if (diff < 0) return 1_000_000 + pr + Math.min(-diff / 60000, 100000);
  return pr + Math.max(0, 200000 - diff / 60000);
}

export function sortTasks(tasks: Task[], sort: SortKey, now: number): Task[] {
  const copy = [...tasks];
  switch (sort) {
    case "impact":
      copy.sort((a, b) => b.impact_score - a.impact_score);
      break;
    case "newest":
      copy.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      break;
    case "urgency":
    default:
      copy.sort((a, b) => urgencyScore(b, now) - urgencyScore(a, now));
      break;
  }
  return copy;
}

export function visibleTasks(
  tasks: Task[],
  f: BoardFilters,
  now: number,
): Task[] {
  return sortTasks(
    tasks.filter((t) => matchesFilters(t, f, now)),
    f.sort,
    now,
  );
}

export function groupByStatus(tasks: Task[]): Record<TaskStatus, Task[]> {
  const out: Record<TaskStatus, Task[]> = {
    new: [],
    agent_working: [],
    ready: [],
    changes_requested: [],
    approved: [],
    done: [],
  };
  for (const t of tasks) out[t.status].push(t);
  return out;
}

export interface CategoryCount {
  active: number;
  ready: number;
  done: number;
  total: number;
}

export function categoryCounts(tasks: Task[]): Record<Category, CategoryCount> {
  const base: Record<Category, CategoryCount> = {
    growth: { active: 0, ready: 0, done: 0, total: 0 },
    admin: { active: 0, ready: 0, done: 0, total: 0 },
    content: { active: 0, ready: 0, done: 0, total: 0 },
    research: { active: 0, ready: 0, done: 0, total: 0 },
    finance: { active: 0, ready: 0, done: 0, total: 0 },
  };
  for (const t of tasks) {
    if (t.archived) continue;
    const c = base[t.category];
    c.total += 1;
    if (t.status === "done") c.done += 1;
    else c.active += 1;
    if (t.status === "ready") c.ready += 1;
  }
  return base;
}

export function countReady(tasks: Task[]): number {
  return tasks.filter((t) => t.status === "ready" && !t.archived).length;
}

/* ------------------------------------------------------------------ */
/* Bulk-approve eligibility + duplicate detection (Table view)         */
/* ------------------------------------------------------------------ */

/** Integrations a task touches that are known but NOT connected. A system that
 *  isn't a tracked integration (e.g. an internal queue) never blocks — only a
 *  real, disconnected connector does. Mirrors how execution decides a task
 *  can't run. */
export function disconnectedSystemsForTask(
  task: Task,
  integrations: Integration[],
): string[] {
  return task.affected_systems.filter((name) => {
    const integ = integrations.find((i) => i.name === name);
    return integ ? !integ.connected : false;
  });
}

/** A task is safe to approve in bulk when it's awaiting approval, not high-risk,
 *  and every integration it needs is connected. High-risk / needs-connection
 *  tasks are skipped so they get a deliberate, one-by-one decision. */
export function isBulkApprovable(task: Task, integrations: Integration[]): boolean {
  return (
    task.status === "ready" &&
    task.risk_level !== "high" &&
    disconnectedSystemsForTask(task, integrations).length === 0
  );
}

/** Why a selected task can't be bulk-approved (for the skip hint). null = eligible. */
export function bulkApproveSkipReason(
  task: Task,
  integrations: Integration[],
): string | null {
  if (task.status !== "ready") return "not awaiting approval";
  if (task.risk_level === "high") return "high risk";
  const missing = disconnectedSystemsForTask(task, integrations);
  if (missing.length) return `needs ${missing.join(", ")}`;
  return null;
}

export const RECENT_DONE_DAYS = 7;

/** A task finished within the recency window — the "Recently completed" tab. */
export function isRecentlyDone(task: Task, now: number): boolean {
  if (task.status !== "done" || task.archived) return false;
  const done = new Date(task.updated_at).getTime();
  return Number.isFinite(done) && now - done <= RECENT_DONE_DAYS * DAY;
}

export interface DuplicateGroup {
  /** Stable key (agent + normalized title). */
  id: string;
  /** The keeper's title (shown as the group heading). */
  title: string;
  agent_id: string;
  /** The task to keep (most recently created). */
  keepId: string;
  /** The near-identical tasks to remove. */
  duplicateIds: string[];
  /** Keeper first, then the duplicates (newest → oldest). */
  tasks: Task[];
}

const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s.!?,;:]+$/g, "")
    .trim();
}

function systemsOverlap(a: string[], b: string[]): boolean {
  if (a.length === 0 && b.length === 0) return true;
  const set = new Set(b);
  return a.some((x) => set.has(x));
}

/**
 * Strict duplicate detection: groups open (non-archived, not-done) tasks that
 * share the SAME agent + a near-identical title + overlapping affected systems,
 * created within 24h of each other. Keeps the most recent; the rest are flagged
 * for removal. Never merges across agents or unrelated systems.
 */
export function findDuplicateGroups(tasks: Task[]): DuplicateGroup[] {
  const open = tasks.filter((t) => !t.archived && t.status !== "done");
  const byKey = new Map<string, Task[]>();
  for (const t of open) {
    const key = `${t.agent_id}::${normalizeTitle(t.title)}`;
    const list = byKey.get(key);
    if (list) list.push(t);
    else byKey.set(key, [t]);
  }

  const groups: DuplicateGroup[] = [];
  for (const [key, members] of byKey) {
    if (members.length < 2) continue;
    const sorted = [...members].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const keeper = sorted[0];
    const keeperTime = new Date(keeper.created_at).getTime();
    const dups = sorted.slice(1).filter(
      (t) =>
        Math.abs(new Date(t.created_at).getTime() - keeperTime) <= DEDUPE_WINDOW_MS &&
        systemsOverlap(t.affected_systems, keeper.affected_systems),
    );
    if (!dups.length) continue;
    groups.push({
      id: key,
      title: keeper.title,
      agent_id: keeper.agent_id,
      keepId: keeper.id,
      duplicateIds: dups.map((t) => t.id),
      tasks: [keeper, ...dups],
    });
  }
  return groups;
}
