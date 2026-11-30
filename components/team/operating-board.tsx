"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  Clock,
  Columns3,
  History,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import {
  createAssignmentAction,
  createHumanProjectAction,
  deleteAssignmentAction,
  deleteHumanProjectAction,
  getAssignedProjectsAction,
  listAssignmentEventsAction,
  listAssignmentsAction,
  listHumanProjectsAction,
  setProjectStagesAction,
  updateAssignmentAction,
  updateHumanProjectAction,
} from "@/app/actions";
import type {
  AssignmentEvent,
  AssignmentStatus,
  HumanProject,
  HumanProjectStatus,
  Project,
  ProjectStage,
  TeamAssignment,
  TeamMember,
} from "@/lib/types";

const ACCENT_BG: Record<string, string> = {
  indigo: "bg-indigo-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  slate: "bg-slate-500",
};

const STATUS_COLS: { key: AssignmentStatus; label: string; tint: string }[] = [
  { key: "assigned", label: "Assigned", tint: "text-muted-foreground" },
  { key: "in_progress", label: "In progress", tint: "text-sky-600 dark:text-sky-400" },
  { key: "blocked", label: "Blocked", tint: "text-amber-600 dark:text-amber-400" },
  { key: "done", label: "Done", tint: "text-success" },
];

const STATUS_PILL: Record<AssignmentStatus, string> = {
  assigned: "border-border bg-muted/50 text-muted-foreground",
  in_progress: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  blocked: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  done: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
}

function Avatar({ member }: { member: Pick<TeamMember, "name" | "emoji" | "accent"> | undefined }) {
  if (!member) {
    return <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] text-muted-foreground">?</div>;
  }
  return (
    <div
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white",
        ACCENT_BG[member.accent] ?? ACCENT_BG.indigo,
      )}
      title={member.name}
    >
      {member.emoji || initials(member.name) || "?"}
    </div>
  );
}

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return iso.slice(0, 16);
  }
}

/** ISO string → value for <input type="datetime-local"> in the viewer's local time. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
  } catch {
    return "";
  }
}

type GroupBy = "status" | "assignee" | "workflow";

// ── Task card ─────────────────────────────────────────────────────────────────

function TaskCard({
  task,
  member,
  onOpen,
}: {
  task: TeamAssignment;
  member: TeamMember | undefined;
  onOpen: () => void;
}) {
  const overdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== "done";
  return (
    <button
      onClick={onOpen}
      className="group flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary/40"
    >
      <div className="text-[13px] font-medium leading-snug">{task.title}</div>
      {task.handoff_note && (
        <p className="line-clamp-2 text-[11px] text-muted-foreground">{task.handoff_note}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Avatar member={member} />
          <span className="truncate font-medium text-foreground">{task.member_name}</span>
        </span>
        {task.deadline && (
          <span className={cn("inline-flex items-center gap-1", overdue && "text-amber-600 dark:text-amber-400")}>
            <CalendarClock className="h-3 w-3" /> {fmtDate(task.deadline)}
          </span>
        )}
        {task.remind_at && (
          <span className="inline-flex items-center gap-1 text-primary" title={`Reminder ${fmtDateTime(task.remind_at)}`}>
            <Bell className="h-3 w-3" />
          </span>
        )}
        {task.project_title && (
          <span className="truncate rounded bg-muted px-1.5 py-0.5 text-[10px]">{task.project_title}</span>
        )}
      </div>
    </button>
  );
}

// ── Column shell ──────────────────────────────────────────────────────────────

function Column({
  label,
  count,
  tint,
  children,
}: {
  label: string;
  count: number;
  tint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-[220px] flex-1 flex-col gap-2">
      <div className={cn("flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide", tint)}>
        <span className="truncate">{label}</span>
        <span className="text-muted-foreground">{count}</span>
      </div>
      <div className="flex flex-col gap-2">
        {children}
        {count === 0 && (
          <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
            —
          </div>
        )}
      </div>
    </div>
  );
}

// ── Task drawer (detail) ───────────────────────────────────────────────────────

function TaskDrawer({
  task,
  members,
  project,
  canManage,
  onClose,
  onChanged,
}: {
  task: TeamAssignment;
  members: TeamMember[];
  project: HumanProject | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState<AssignmentStatus>(task.status);
  const [stage, setStage] = useState(task.stage);
  const [deadline, setDeadline] = useState(task.deadline ? task.deadline.slice(0, 10) : "");
  const [remindAt, setRemindAt] = useState(toLocalInput(task.remind_at));
  const [notes, setNotes] = useState(task.notes);
  const [savingNotes, setSavingNotes] = useState(false);
  const [events, setEvents] = useState<AssignmentEvent[] | null>(null);
  const stages = project?.stages ?? [];
  const member = members.find((m) => m.id === task.member_id);

  useEffect(() => {
    let on = true;
    listAssignmentEventsAction(task.id).then((r) => {
      if (on) setEvents(r);
    });
    return () => {
      on = false;
    };
  }, [task.id]);

  async function patch(p: Parameters<typeof updateAssignmentAction>[1]) {
    await updateAssignmentAction(task.id, p);
    listAssignmentEventsAction(task.id).then(setEvents);
    onChanged();
  }

  async function saveNotes() {
    setSavingNotes(true);
    await updateAssignmentAction(task.id, { notes });
    setSavingNotes(false);
    listAssignmentEventsAction(task.id).then(setEvents);
    onChanged();
  }

  async function remove() {
    if (!window.confirm(`Delete "${task.title}"? Its history is removed too.`)) return;
    await deleteAssignmentAction(task.id);
    onChanged();
    onClose();
  }

  return (
    <Dialog open onClose={onClose} title={task.title} className="max-w-2xl">
      <div className="flex max-h-[76vh] flex-col gap-4 overflow-y-auto pr-1">
        {task.handoff_note && (
          <p className="whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-[13px] text-muted-foreground">
            {task.handoff_note}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Assignee</Label>
            <div className="mt-1 flex items-center gap-2 text-sm">
              <Avatar member={member} /> {task.member_name}
            </div>
          </div>
          <div>
            <Label>Status</Label>
            <Select
              value={status}
              disabled={!canManage}
              onChange={(e) => {
                const v = e.target.value as AssignmentStatus;
                setStatus(v);
                void patch({ status: v });
              }}
              className="h-8 text-xs"
            >
              {STATUS_COLS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          {stages.length > 0 && (
            <div>
              <Label>Workflow column</Label>
              <Select
                value={stage}
                disabled={!canManage}
                onChange={(e) => {
                  setStage(e.target.value);
                  void patch({ stage: e.target.value });
                }}
                className="h-8 text-xs"
              >
                <option value="">— unplaced —</option>
                {stages.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label>Deadline</Label>
            <Input
              type="date"
              value={deadline}
              disabled={!canManage}
              onChange={(e) => setDeadline(e.target.value)}
              onBlur={() => deadline !== (task.deadline ? task.deadline.slice(0, 10) : "") && patch({ deadline: deadline || null })}
              className="h-8 text-xs"
            />
          </div>
          <div className="col-span-2">
            <Label>Follow-up reminder</Label>
            <div className="flex items-center gap-2">
              <Input
                type="datetime-local"
                value={remindAt}
                disabled={!canManage}
                onChange={(e) => setRemindAt(e.target.value)}
                onBlur={() =>
                  remindAt !== toLocalInput(task.remind_at) &&
                  patch({ remind_at: remindAt ? new Date(remindAt).toISOString() : null })
                }
                className="h-8 text-xs"
              />
              {remindAt && canManage && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => {
                    setRemindAt("");
                    void patch({ remind_at: null });
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {task.member_name} gets an in-app, Slack, and email ping when this time arrives.
            </p>
          </div>
        </div>

        <div>
          <Label>Working notes</Label>
          <Textarea
            rows={4}
            value={notes}
            disabled={!canManage}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Running notes the team updates day to day…"
          />
          {canManage && notes !== task.notes && (
            <div className="mt-1 flex justify-end">
              <Button size="sm" onClick={saveNotes} disabled={savingNotes}>
                {savingNotes && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save notes
              </Button>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <History className="h-3.5 w-3.5" /> History
          </div>
          {events === null ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
            </div>
          ) : events.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No changes recorded yet.</p>
          ) : (
            <ol className="mt-2 flex flex-col gap-2 border-l border-border pl-3">
              {events.map((e) => (
                <li key={e.id} className="relative text-[12px]">
                  <span className="absolute -left-[15px] top-1.5 h-2 w-2 rounded-full bg-primary/60" />
                  <span className="text-foreground">{describeEvent(e)}</span>
                  <span className="ml-1.5 text-muted-foreground">· {fmtDateTime(e.created_at)}</span>
                  {e.actor_name && <span className="ml-1 text-muted-foreground">by {e.actor_name}</span>}
                </li>
              ))}
            </ol>
          )}
        </div>

        {canManage && (
          <div className="flex justify-between border-t border-border pt-3">
            <Button variant="ghost" size="sm" onClick={remove}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function describeEvent(e: AssignmentEvent): string {
  switch (e.kind) {
    case "created":
      return `Created${e.to_label ? ` · assigned to ${e.to_label}` : ""}`;
    case "status":
      return `Status: ${e.from_label || "—"} → ${e.to_label || "—"}`;
    case "stage":
      return `Moved: ${e.from_label || "—"} → ${e.to_label || "—"}`;
    case "note":
      return e.detail || "Updated notes";
    case "reminder":
      return e.detail || "Reminder";
    case "reassign":
      return `Reassigned to ${e.to_label}`;
    default:
      return e.detail || e.kind;
  }
}

// ── New task dialog ────────────────────────────────────────────────────────────

function NewTaskDialog({
  open,
  members,
  projects,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  open: boolean;
  members: TeamMember[];
  projects: HumanProject[];
  defaultProjectId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [memberId, setMemberId] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? "");
  const [deadline, setDeadline] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMemberId(members[0]?.id ?? "");
    setTitle("");
    setNote("");
    setProjectId(defaultProjectId ?? "");
    setDeadline("");
    setRemindAt("");
    setError(null);
  }, [open, members, defaultProjectId]);

  async function save() {
    if (!memberId) return setError("Pick who's doing it.");
    if (!title.trim()) return setError("Give the task a title.");
    setSaving(true);
    setError(null);
    const r = await createAssignmentAction({
      member_id: memberId,
      title,
      handoff_note: note,
      project_id: projectId || null,
      deadline: deadline || null,
      remind_at: remindAt ? new Date(remindAt).toISOString() : null,
    });
    setSaving(false);
    if ("ok" in r && r.ok) {
      onSaved();
      onClose();
    } else {
      setError("error" in r ? r.error : "Couldn't create the task.");
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="New task">
      <div className="flex flex-col gap-3">
        <div>
          <Label>What needs doing *</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Draft the Q3 launch email" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Assign to *</Label>
            <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.is_owner ? " (You)" : ""}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Project</Label>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">— none —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label>Context / handoff note</Label>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Links, what done looks like…" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Deadline</Label>
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div>
            <Label>Follow-up reminder</Label>
            <Input type="datetime-local" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add task
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ── Edit columns dialog ────────────────────────────────────────────────────────

function ColumnsDialog({
  open,
  project,
  onClose,
  onSaved,
}: {
  open: boolean;
  project: HumanProject | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [labels, setLabels] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !project) return;
    setLabels(project.stages.map((s) => s.label));
  }, [open, project]);

  async function save() {
    if (!project) return;
    setSaving(true);
    const stages: ProjectStage[] = labels
      .map((label) => label.trim())
      .filter(Boolean)
      .map((label) => ({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label }));
    await setProjectStagesAction(project.id, stages);
    setSaving(false);
    onSaved();
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Workflow columns · ${project?.title ?? ""}`}>
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          The stages a task moves through in this project. Reorder or rename to match how the team actually works.
        </p>
        {labels.map((label, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <Input value={label} onChange={(e) => setLabels((p) => p.map((x, idx) => (idx === i ? e.target.value : x)))} />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => setLabels((p) => p.filter((_, idx) => idx !== i))}
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>
        ))}
        <Button variant="secondary" size="sm" className="self-start" onClick={() => setLabels((p) => [...p, ""])}>
          <Plus className="h-3.5 w-3.5" /> Add column
        </Button>
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save columns
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ── Project dialog (create / edit / delete) ────────────────────────────────────

const PROJECT_STATUSES: { key: HumanProjectStatus; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "on_hold", label: "On hold" },
  { key: "done", label: "Done" },
];

function ProjectDialog({
  open,
  project,
  members,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  project: HumanProject | null;
  members: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<HumanProjectStatus>("active");
  const [lead, setLead] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(project?.title ?? "");
    setSummary(project?.summary ?? "");
    setStatus(project?.status ?? "active");
    setLead(project?.lead_member_id ?? "");
    setDeadline(project?.deadline ? project.deadline.slice(0, 10) : "");
    setError(null);
  }, [open, project]);

  async function save() {
    if (!title.trim()) return setError("Give the project a title.");
    setSaving(true);
    setError(null);
    const payload = { title, summary, status, lead_member_id: lead || null, deadline: deadline || null };
    const r = project ? await updateHumanProjectAction(project.id, payload) : await createHumanProjectAction(payload);
    setSaving(false);
    if ("ok" in r && r.ok) {
      onSaved();
      onClose();
    } else {
      setError("error" in r ? r.error : "Couldn't save the project.");
    }
  }

  async function remove() {
    if (!project) return;
    if (!window.confirm(`Delete "${project.title}"? Its tasks are kept but detached from the project.`)) return;
    await deleteHumanProjectAction(project.id);
    onDeleted();
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title={project ? "Edit project" : "New project"}>
      <div className="flex flex-col gap-3">
        <div>
          <Label>Title *</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Q3 product launch" />
        </div>
        <div>
          <Label>What it is / the goal</Label>
          <Textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Lead</Label>
            <Select value={lead} onChange={(e) => setLead(e.target.value)}>
              <option value="">Owner (you)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as HumanProjectStatus)}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Deadline</Label>
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="mt-1 flex items-center justify-between gap-2">
          {project ? (
            <Button variant="ghost" size="sm" onClick={remove}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} {project ? "Save" : "Create"}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

// ── The board ──────────────────────────────────────────────────────────────────

export function OperatingBoard({ members, canManage }: { members: TeamMember[]; canManage: boolean }) {
  const router = useRouter();
  const [projects, setProjects] = useState<HumanProject[]>([]);
  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [aiProjects, setAiProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<string | "all">("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("status");
  const [drawer, setDrawer] = useState<TeamAssignment | null>(null);
  const [newTask, setNewTask] = useState(false);
  const [projectDialog, setProjectDialog] = useState<{ open: boolean; project: HumanProject | null }>({
    open: false,
    project: null,
  });
  const [editCols, setEditCols] = useState(false);

  async function refresh() {
    const [p, a, ai] = await Promise.all([
      listHumanProjectsAction(),
      listAssignmentsAction(),
      getAssignedProjectsAction(),
    ]);
    setProjects(p);
    setAssignments(a);
    setAiProjects(ai);
    setLoading(false);
  }
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const selProject = sel === "all" ? null : projects.find((p) => p.id === sel) ?? null;

  const scoped = useMemo(() => {
    if (sel === "all") return assignments;
    return assignments.filter((a) => a.project_id === sel);
  }, [assignments, sel]);

  const scopedAi = useMemo(() => {
    if (sel === "all") return aiProjects;
    // AI projects aren't attached to human projects; show them only on "All work".
    return [];
  }, [aiProjects, sel]);

  // Keep the drawer task in sync with refreshed data.
  const drawerTask = drawer ? scoped.find((t) => t.id === drawer.id) ?? assignments.find((t) => t.id === drawer.id) ?? drawer : null;

  function openTask(t: TeamAssignment) {
    setDrawer(t);
  }

  const columns = useMemo(() => {
    if (groupBy === "status") {
      return STATUS_COLS.map((c) => ({
        key: c.key,
        label: c.label,
        tint: c.tint,
        tasks: scoped.filter((t) => t.status === c.key),
      }));
    }
    if (groupBy === "assignee") {
      const withTasks = members.filter((m) => scoped.some((t) => t.member_id === m.id));
      return withTasks.map((m) => ({
        key: m.id,
        label: m.name + (m.is_owner ? " (You)" : ""),
        tint: "",
        tasks: scoped.filter((t) => t.member_id === m.id),
      }));
    }
    // workflow
    if (selProject) {
      const cols = selProject.stages.map((s) => ({
        key: s.key,
        label: s.label,
        tint: "",
        tasks: scoped.filter((t) => (t.stage || "") === s.key),
      }));
      const firstKey = selProject.stages[0]?.key ?? "";
      const placed = new Set(selProject.stages.map((s) => s.key));
      const unplaced = scoped.filter((t) => !placed.has(t.stage || ""));
      if (unplaced.length && cols[0]) cols[0] = { ...cols[0], tasks: [...cols[0].tasks, ...unplaced.filter((t) => (t.stage || "") !== firstKey)] };
      return cols;
    }
    // "All work" + workflow → group by project
    const byProject = projects.map((p) => ({
      key: p.id,
      label: p.title,
      tint: "",
      tasks: scoped.filter((t) => t.project_id === p.id),
    }));
    const standalone = scoped.filter((t) => !t.project_id);
    return [...byProject, { key: "_none", label: "No project", tint: "", tasks: standalone }].filter(
      (c) => c.tasks.length > 0 || c.key !== "_none",
    );
  }, [groupBy, scoped, members, selProject, projects]);

  if (loading) {
    return (
      <div className="flex justify-center py-16 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      {/* Project rail */}
      <aside className="flex shrink-0 flex-col gap-1 lg:w-52">
        <button
          onClick={() => setSel("all")}
          className={cn(
            "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition",
            sel === "all" ? "bg-primary/12 font-medium text-primary" : "text-muted-foreground hover:bg-accent",
          )}
        >
          <span>All work</span>
          <span className="text-[11px] tabular-nums">{assignments.length}</span>
        </button>
        {projects.map((p) => (
          <button
            key={p.id}
            onClick={() => setSel(p.id)}
            className={cn(
              "flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-left text-sm transition",
              sel === p.id ? "bg-primary/12 font-medium text-primary" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <span className="truncate">{p.title}</span>
            <span className="shrink-0 text-[11px] tabular-nums">
              {p.open_tasks}/{p.total_tasks}
            </span>
          </button>
        ))}
        {canManage && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 justify-start text-muted-foreground"
            onClick={() => setProjectDialog({ open: true, project: null })}
          >
            <Plus className="h-3.5 w-3.5" /> New project
          </Button>
        )}
      </aside>

      {/* Main */}
      <div className="min-w-0 flex-1">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{selProject ? selProject.title : "All work"}</span>
            <Segmented
              options={[
                { value: "status", label: "Status" },
                { value: "assignee", label: "Assignee" },
                { value: "workflow", label: selProject ? "Workflow" : "By project" },
              ]}
              value={groupBy}
              onChange={(v) => setGroupBy(v as GroupBy)}
            />
          </div>
          <div className="flex items-center gap-2">
            {canManage && selProject && (
              <Button variant="outline" size="sm" onClick={() => setProjectDialog({ open: true, project: selProject })}>
                Edit project
              </Button>
            )}
            {canManage && groupBy === "workflow" && selProject && (
              <Button variant="outline" size="sm" onClick={() => setEditCols(true)}>
                <Columns3 className="h-3.5 w-3.5" /> Columns
              </Button>
            )}
            {canManage && (
              <Button size="sm" onClick={() => setNewTask(true)} disabled={!members.length}>
                <Plus className="h-4 w-4" /> New task
              </Button>
            )}
          </div>
        </div>

        {selProject?.summary && <p className="mb-3 text-xs text-muted-foreground">{selProject.summary}</p>}

        {scopedAi.length > 0 && (
          <div className="mb-3 flex flex-col gap-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              AI projects running
            </div>
            <div className="flex flex-wrap gap-2">
              {scopedAi.map((p) => {
                const prog = p.progress ?? { total: 0, done: 0 };
                const who = p.assigned_member_id ? memberById.get(p.assigned_member_id) : undefined;
                return (
                  <button
                    key={p.id}
                    onClick={() => router.push(`/projects?open=${p.id}`)}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-xs transition hover:border-primary/40"
                  >
                    <Sparkles className="h-3 w-3 text-primary" />
                    <span className="max-w-[180px] truncate font-medium">{p.title}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {prog.done}/{prog.total}
                    </span>
                    {who && <Avatar member={who} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {scoped.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-12 text-center text-muted-foreground">
            <Clock className="h-8 w-8 opacity-40" />
            <p className="max-w-xs text-sm">
              No tasks here yet.{canManage ? " Add the first one — assign it, set a deadline, and a follow-up reminder." : ""}
            </p>
            {canManage && (
              <Button size="sm" onClick={() => setNewTask(true)} disabled={!members.length}>
                <Plus className="h-4 w-4" /> New task
              </Button>
            )}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {columns.map((col) => (
              <Column key={col.key} label={col.label} count={col.tasks.length} tint={col.tint}>
                {col.tasks.map((t) => (
                  <TaskCard key={t.id} task={t} member={memberById.get(t.member_id)} onOpen={() => openTask(t)} />
                ))}
              </Column>
            ))}
          </div>
        )}
      </div>

      {drawerTask && (
        <TaskDrawer
          task={drawerTask}
          members={members}
          project={drawerTask.project_id ? projects.find((p) => p.id === drawerTask.project_id) ?? null : null}
          canManage={canManage}
          onClose={() => setDrawer(null)}
          onChanged={refresh}
        />
      )}
      <NewTaskDialog
        open={newTask}
        members={members}
        projects={projects}
        defaultProjectId={sel === "all" ? null : sel}
        onClose={() => setNewTask(false)}
        onSaved={refresh}
      />
      <ProjectDialog
        open={projectDialog.open}
        project={projectDialog.project}
        members={members}
        onClose={() => setProjectDialog({ open: false, project: null })}
        onSaved={refresh}
        onDeleted={() => {
          if (projectDialog.project && sel === projectDialog.project.id) setSel("all");
          refresh();
        }}
      />
      <ColumnsDialog open={editCols} project={selProject} onClose={() => setEditCols(false)} onSaved={refresh} />
    </div>
  );
}
