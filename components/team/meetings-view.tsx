"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileText,
  Gavel,
  ListChecks,
  Loader2,
  Mail,
  NotebookPen,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import {
  createAssignmentAction,
  createTeamMeetingAction,
  deleteTeamMeetingAction,
  importNotionMeetingAction,
  listAssignmentsAction,
  listMeetingAssignmentsAction,
  listMeetingTasksAction,
  listNotionMeetingPagesAction,
  listTeamMeetingsAction,
  previewNotionMeetingAction,
  stageOutboundDraftAction,
  updateAssignmentAction,
  updateTeamMeetingAction,
} from "@/app/actions";
import type { AssignmentStatus, MeetingTask, TeamAssignment, TeamMeeting, TeamMember } from "@/lib/types";

const MEETING_ACCENT: Record<string, string> = {
  indigo: "bg-indigo-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  slate: "bg-slate-500",
};

function mInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
}

function MAvatar({ member }: { member: Pick<TeamMember, "name" | "emoji" | "accent"> | undefined }) {
  if (!member) {
    return <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] text-muted-foreground">?</span>;
  }
  return (
    <span
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white",
        MEETING_ACCENT[member.accent] ?? MEETING_ACCENT.indigo,
      )}
      title={member.name}
    >
      {member.emoji || mInitials(member.name) || "?"}
    </span>
  );
}

function fmtFollowUp(iso: string | null): string {
  if (!iso) return "no date";
  try {
    return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return iso.slice(0, 16);
  }
}

type NotionPage = Awaited<ReturnType<typeof listNotionMeetingPagesAction>>["pages"][number];
type ActionRow = {
  title: string;
  detail: string;
  owner_name: string | null;
  member_id: string | null;
  due: string | null;
  include: boolean;
};

type BriefTask = { title: string; assignee: string | null; due: string | null };

/**
 * Format a meeting's action items + summary as an email body — ACTION ITEMS FIRST
 * (assignee + deadline), then the meeting summary — ready to copy or send to the team.
 */
function buildMeetingEmail(input: {
  title: string;
  date: string;
  summary: string;
  tasks: BriefTask[];
}): { subject: string; body: string } {
  const dateLabel = input.date ? fmtDate(input.date) : "";
  const lines: string[] = [];
  lines.push("Hi team,");
  lines.push("");
  lines.push(`Here are the action items and notes from ${input.title}${dateLabel ? ` (${dateLabel})` : ""}.`);
  lines.push("");
  if (input.tasks.length) {
    lines.push("ACTION ITEMS");
    for (const t of input.tasks) {
      const bits: string[] = [];
      if (t.assignee) bits.push(t.assignee);
      if (t.due) bits.push(`due ${fmtDate(t.due)}`);
      lines.push(`• ${t.title}${bits.length ? ` — ${bits.join(", ")}` : ""}`);
    }
    lines.push("");
  }
  if (input.summary.trim()) {
    lines.push("MEETING SUMMARY");
    lines.push(input.summary.trim());
    lines.push("");
  }
  lines.push("Thanks");
  return { subject: `Action items & notes — ${input.title}`, body: lines.join("\n") };
}

/**
 * Review + send a meeting brief as an email: an editable preview (tasks first, then
 * summary), pre-addressed to the attendees. Copy it, or stage it as a draft in the
 * Email Manager to review and send there. Nothing sends from here.
 */
function EmailBriefDialog({
  open,
  onClose,
  meeting,
  tasks,
  recipients,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  meeting: { title: string; date: string; summary: string };
  tasks: BriefTask[];
  recipients: { name: string; email: string }[];
  loading: boolean;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (!open || loading) return;
    const e = buildMeetingEmail({ title: meeting.title, date: meeting.date, summary: meeting.summary, tasks });
    setSubject(e.subject);
    setBody(e.body);
    setCopied(false);
    setResult(null);
  }, [open, loading, meeting.title, meeting.date, meeting.summary, tasks]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setResult({ ok: false, msg: "Couldn't copy — select the text and copy manually." });
    }
  }

  async function draft() {
    setDrafting(true);
    setResult(null);
    const to = recipients[0]?.email ?? "";
    const cc = recipients.slice(1).map((r) => r.email).join(", ");
    const r = await stageOutboundDraftAction({
      to,
      cc,
      subject,
      body,
      recipientName: recipients.map((x) => x.name).join(", "),
    });
    setDrafting(false);
    if ("ok" in r && r.ok) setResult({ ok: true, msg: "Drafted in the Email Manager — review recipients and send there." });
    else setResult({ ok: false, msg: "error" in r ? r.error : "Couldn't create the draft." });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Email the team" className="max-w-2xl">
      {loading ? (
        <div className="flex justify-center py-10 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className="flex max-h-[75vh] flex-col gap-3 overflow-y-auto pr-1">
          <div>
            <Label>To</Label>
            {recipients.length ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {recipients.map((r) => (
                  <span
                    key={r.email}
                    className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
                    title={r.email}
                  >
                    {r.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                No attendee emails on file — you can add recipients in the Email Manager after drafting.
              </p>
            )}
          </div>
          <div>
            <Label>Subject</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <Label>Message (action items first, then the summary)</Label>
            <Textarea rows={14} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-[12.5px]" />
          </div>

          {result && (
            <div
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[13px]",
                result.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
              )}
            >
              <span>{result.msg}</span>
              {result.ok && (
                <Button size="sm" variant="outline" onClick={() => router.push("/email")}>
                  <ExternalLink className="h-3.5 w-3.5" /> Open Email Manager
                </Button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button size="sm" onClick={draft} disabled={drafting}>
              {drafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Draft in Email Manager
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Pull the trailing 32-hex page id out of a Notion page URL (or accept a raw id). */
function parseNotionPageId(input: string): string | null {
  const runs = input.replace(/[^0-9a-fA-F]/g, " ").match(/[0-9a-fA-F]{32}/g);
  return runs ? runs[runs.length - 1] : null;
}

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

const STATUS_META: Record<AssignmentStatus, { label: string; cls: string }> = {
  assigned: { label: "Assigned", cls: "border-border bg-muted/50 text-muted-foreground" },
  in_progress: { label: "In progress", cls: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400" },
  blocked: { label: "Blocked", cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  done: { label: "Done", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
};

/** Group the live board tasks into a meeting agenda — each task appears once,
 *  in the first bucket it qualifies for (blocked → due soon → in progress). */
function buildAgenda(assignments: TeamAssignment[]): { g: string; items: TeamAssignment[] }[] {
  const now = Date.now();
  const WEEK = 7 * 24 * 3600 * 1000;
  const seen = new Set<string>();
  const take = (pred: (a: TeamAssignment) => boolean): TeamAssignment[] => {
    const out: TeamAssignment[] = [];
    for (const a of assignments) {
      if (!seen.has(a.id) && pred(a)) {
        seen.add(a.id);
        out.push(a);
      }
    }
    return out;
  };
  const blocked = take((a) => a.status === "blocked");
  const dueSoon = take((a) => a.status !== "done" && !!a.deadline && new Date(a.deadline).getTime() - now < WEEK);
  const inProgress = take((a) => a.status === "in_progress");
  return [
    { g: "Blocked — needs a decision", items: blocked },
    { g: "Due this week", items: dueSoon },
    { g: "In progress", items: inProgress },
  ].filter((grp) => grp.items.length);
}

/**
 * The live meeting / daily-review workspace: walk the board agenda on the left,
 * discuss + capture notes + assign action items (with reminders) + record
 * decisions on the right. Everything persists in place — action items become team
 * tasks, notes save to the task, decisions save to the meeting record.
 */
function MeetingWorkspace({
  meeting,
  members,
  canManage,
  onExit,
  onMeetingChanged,
}: {
  meeting: TeamMeeting;
  members: TeamMember[];
  canManage: boolean;
  onExit: () => void;
  onMeetingChanged: () => void;
}) {
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const [assignments, setAssignments] = useState<TeamAssignment[] | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [actions, setActions] = useState<MeetingTask[] | null>(null);
  const [decisions, setDecisions] = useState<string[]>(meeting.decisions);
  const [capture, setCapture] = useState("");
  const [captureDirty, setCaptureDirty] = useState(false);
  const [aTitle, setATitle] = useState("");
  const [aWho, setAWho] = useState("");
  const [aWhen, setAWhen] = useState("");
  const [aSaving, setASaving] = useState(false);
  const [dInput, setDInput] = useState("");

  function loadAssignments() {
    listAssignmentsAction().then(setAssignments);
  }
  function loadActions() {
    listMeetingTasksAction(meeting.id).then(setActions);
  }
  useEffect(() => {
    loadAssignments();
    loadActions();
  }, [meeting.id]);
  useEffect(() => {
    if (!aWho && members.length) setAWho(members[0].id);
  }, [members, aWho]);

  const agenda = useMemo(() => (assignments ? buildAgenda(assignments) : []), [assignments]);
  const sel = assignments?.find((a) => a.id === selId) ?? null;

  // Load the selected task's working notes into the capture box.
  useEffect(() => {
    const t = assignments?.find((a) => a.id === selId);
    if (t) {
      setCapture(t.notes || "");
      setCaptureDirty(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId]);

  async function toggleDone(a: TeamAssignment) {
    const next: AssignmentStatus = a.status === "done" ? "assigned" : "done";
    setAssignments((prev) => prev?.map((x) => (x.id === a.id ? { ...x, status: next } : x)) ?? prev);
    await updateAssignmentAction(a.id, { status: next });
  }

  async function saveCapture() {
    if (!sel) return;
    await updateAssignmentAction(sel.id, { notes: capture });
    setCaptureDirty(false);
    setAssignments((prev) => prev?.map((x) => (x.id === sel.id ? { ...x, notes: capture } : x)) ?? prev);
  }

  async function addAction() {
    if (!aTitle.trim() || !aWho) return;
    setASaving(true);
    const iso = aWhen ? new Date(aWhen).toISOString() : null;
    const r = await createAssignmentAction({
      member_id: aWho,
      title: aTitle,
      ref_type: "meeting",
      ref_id: meeting.id,
      // The follow-up time doubles as the deadline and the reminder.
      deadline: iso,
      remind_at: iso,
    });
    setASaving(false);
    if ("ok" in r && r.ok) {
      setATitle("");
      setAWhen("");
      loadActions();
      loadAssignments();
    }
  }

  async function addDecision() {
    const text = dInput.trim();
    if (!text) return;
    const next = [...decisions, text];
    setDecisions(next);
    setDInput("");
    await updateTeamMeetingAction(meeting.id, { decisions: next });
    onMeetingChanged();
  }
  async function removeDecision(i: number) {
    const next = decisions.filter((_, idx) => idx !== i);
    setDecisions(next);
    await updateTeamMeetingAction(meeting.id, { decisions: next });
    onMeetingChanged();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onExit}>
          <ChevronLeft className="h-4 w-4" /> All meetings
        </Button>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{meeting.title}</div>
          <div className="text-[11px] text-muted-foreground">{fmtDate(meeting.meeting_date)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        {/* Agenda — the live board */}
        <div className="h-max rounded-xl border border-border bg-card p-3">
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Agenda · live board
          </div>
          <p className="mb-2 text-[11px] text-muted-foreground">
            Walk the board together. Tick items as you resolve them; capture notes and decisions in place.
          </p>
          {assignments === null ? (
            <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
            </div>
          ) : agenda.length === 0 ? (
            <p className="py-4 text-xs text-muted-foreground">Nothing blocked, due this week, or in progress right now.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {agenda.map((grp) => (
                <div key={grp.g}>
                  <div className="px-1 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {grp.g} · {grp.items.length}
                  </div>
                  {grp.items.map((t) => (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-2 py-1.5 transition",
                        selId === t.id ? "border-primary/30 bg-primary/8" : "border-transparent hover:bg-accent",
                      )}
                    >
                      <button
                        onClick={() => toggleDone(t)}
                        aria-label="Toggle done"
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition",
                          t.status === "done" ? "border-emerald-500 bg-emerald-500 text-white" : "border-border",
                        )}
                      >
                        {t.status === "done" && <Check className="h-3 w-3" />}
                      </button>
                      <button
                        onClick={() => setSelId(t.id)}
                        className={cn(
                          "min-w-0 flex-1 truncate text-left text-[12.5px] font-medium",
                          t.status === "done" && "text-muted-foreground line-through",
                        )}
                      >
                        {t.title}
                      </button>
                      <MAvatar member={memberById.get(t.member_id)} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Now discussing + action items + decisions */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-2 text-sm font-semibold">Now discussing</div>
            {sel ? (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-semibold">{sel.title}</span>
                  <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", STATUS_META[sel.status].cls)}>
                    {STATUS_META[sel.status].label}
                  </span>
                  {sel.member_name && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <MAvatar member={memberById.get(sel.member_id)} /> {sel.member_name}
                    </span>
                  )}
                </div>
                <Textarea
                  rows={4}
                  value={capture}
                  disabled={!canManage}
                  onChange={(e) => {
                    setCapture(e.target.value);
                    setCaptureDirty(true);
                  }}
                  placeholder="Discussion + notes for this task — saved to the task's working notes so they survive to next time."
                />
                {captureDirty && canManage && (
                  <div className="mt-1 flex justify-end">
                    <Button size="sm" onClick={saveCapture}>
                      Save notes to task
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Pick an item from the agenda to discuss and take notes on it.</p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <ListChecks className="h-4 w-4" /> Action items
              <span className="text-[11px] font-normal text-muted-foreground">· assigned + reminded</span>
            </div>
            {actions === null ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
              </div>
            ) : actions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No action items yet. Add one below.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {actions.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium">{t.title}</div>
                      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Bell className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t.assignee_name}</span>
                        {t.deadline && <span className="shrink-0">· reminds {fmtFollowUp(t.deadline)}</span>}
                      </div>
                    </div>
                    <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium", STATUS_META[t.status].cls)}>
                      {STATUS_META[t.status].label}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {canManage && (
              <div className="mt-2 flex flex-col gap-1.5 rounded-lg border border-dashed border-border p-2 sm:flex-row sm:items-end">
                <Input
                  value={aTitle}
                  onChange={(e) => setATitle(e.target.value)}
                  placeholder="New task from this meeting…"
                  className="min-w-0 flex-1 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void addAction();
                  }}
                />
                <select
                  value={aWho}
                  onChange={(e) => setAWho(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs"
                  aria-label="Assign to"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.is_owner ? " (You)" : ""}
                    </option>
                  ))}
                </select>
                <Input
                  type="datetime-local"
                  value={aWhen}
                  onChange={(e) => setAWhen(e.target.value)}
                  className="w-auto text-xs"
                  title="Follow-up date & time"
                />
                <Button size="sm" onClick={addAction} disabled={aSaving || !aTitle.trim()}>
                  {aSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Assign
                </Button>
              </div>
            )}
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Bell className="h-3 w-3" /> Assignees get an automatic reminder (in-app, Slack, email) as the follow-up time
              approaches — and it shows on the team board.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <Gavel className="h-4 w-4" /> Decisions
              <span className="text-[11px] font-normal text-muted-foreground">· captured this meeting</span>
            </div>
            {decisions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No decisions recorded yet.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {decisions.map((d, i) => (
                  <div
                    key={i}
                    className="group flex items-start justify-between gap-2 rounded-lg border border-border bg-muted/20 px-2.5 py-1.5"
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Decided
                      </span>
                      <span className="text-[13px]">{d}</span>
                    </div>
                    {canManage && (
                      <button
                        onClick={() => removeDecision(i)}
                        className="shrink-0 opacity-0 transition group-hover:opacity-100"
                        aria-label="Remove decision"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {canManage && (
              <div className="mt-2 flex gap-2">
                <Input
                  value={dInput}
                  onChange={(e) => setDInput(e.target.value)}
                  placeholder="Record a decision…"
                  className="text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void addDecision();
                  }}
                />
                <Button size="sm" onClick={addDecision} disabled={!dInput.trim()}>
                  Add
                </Button>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button size="sm" onClick={onExit}>
              <Check className="h-4 w-4" /> End &amp; save review
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NotionImportDialog({
  open,
  members,
  onClose,
  onImported,
}: {
  open: boolean;
  members: TeamMember[];
  onClose: () => void;
  onImported: () => void;
}) {
  const [step, setStep] = useState<"pick" | "review">("pick");
  const [loadingPages, setLoadingPages] = useState(false);
  const [connected, setConnected] = useState(true);
  const [pages, setPages] = useState<NotionPage[]>([]);
  const [pageErr, setPageErr] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Review-step state (the confirmed, editable meeting).
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [attendeeIds, setAttendeeIds] = useState<string[]>([]);
  const [rows, setRows] = useState<ActionRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep("pick");
    setManualUrl("");
    setErr(null);
    setPageErr(null);
    setTitle("");
    setDate("");
    setSummary("");
    setNotes("");
    setAttendeeIds([]);
    setRows([]);
    setCopied(false);
    void loadPages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function loadPages() {
    setLoadingPages(true);
    const r = await listNotionMeetingPagesAction();
    setConnected(r.connected);
    setPages(r.pages);
    setPageErr(r.error ?? null);
    setLoadingPages(false);
  }

  async function analyze(pageId: string, pageTitle?: string) {
    setAnalyzing(true);
    setErr(null);
    const p = await previewNotionMeetingAction(pageId, pageTitle);
    setAnalyzing(false);
    if (!p.ok) {
      setErr(p.error ?? "Couldn't read that meeting.");
      return;
    }
    setTitle(p.title);
    setDate(p.date ?? new Date().toISOString().slice(0, 10));
    setSummary(p.summary ?? "");
    setNotes(p.summary ? `${p.summary}\n\n${p.notes}` : p.notes);
    setAttendeeIds(p.attendee_ids);
    setRows(p.actions.map((a) => ({ ...a, include: true })));
    setStep("review");
  }

  function analyzeManual() {
    const id = parseNotionPageId(manualUrl);
    if (!id) {
      setErr("Paste a valid Notion page link.");
      return;
    }
    void analyze(id);
  }

  function patchRow(i: number, patch: Partial<ActionRow>) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  async function doImport() {
    if (!title.trim()) {
      setErr("Give the meeting a title.");
      return;
    }
    setSaving(true);
    setErr(null);
    const r = await importNotionMeetingAction({
      title,
      meeting_date: new Date(date || new Date().toISOString().slice(0, 10)).toISOString(),
      notes,
      attendee_ids: attendeeIds,
      actions: rows
        .filter((row) => row.include && row.title.trim())
        .map((row) => ({ title: row.title, detail: row.detail, member_id: row.member_id, deadline: row.due })),
    });
    setSaving(false);
    if ("ok" in r && r.ok) {
      onImported();
      onClose();
    } else {
      setErr("error" in r ? r.error : "Couldn't import the meeting.");
    }
  }

  /** Copy the action items + summary for pasting into an email — before importing. */
  async function copyForEmail() {
    const tasks: BriefTask[] = rows
      .filter((r) => r.include && r.title.trim())
      .map((r) => ({
        title: r.title,
        assignee: r.member_id ? members.find((m) => m.id === r.member_id)?.name ?? null : r.owner_name || null,
        due: r.due,
      }));
    const { subject, body } = buildMeetingEmail({ title, date, summary: summary || notes, tasks });
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked — no-op */
    }
  }

  const assignedCount = rows.filter((r) => r.include && r.member_id).length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={step === "pick" ? "Import a meeting from Notion" : "Review & assign"}
      className={step === "review" ? "max-w-2xl" : undefined}
    >
      {step === "pick" ? (
        <div className="flex flex-col gap-3">
          {analyzing ? (
            <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Reading the meeting and pulling out action items…</p>
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Pull a meeting transcript from Notion. We&apos;ll structure it, then you confirm who attended and assign
                the action items as tasks.
              </p>

              {!connected ? (
                <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                  Notion isn&apos;t connected.{" "}
                  <a href="/integrations" className="font-medium text-primary underline">
                    Connect it in Integrations
                  </a>{" "}
                  and share your meeting-notes page with the Operator integration.
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <Input
                      value={manualUrl}
                      onChange={(e) => setManualUrl(e.target.value)}
                      placeholder="Paste a Notion page link"
                      className="text-sm"
                    />
                    <Button onClick={analyzeManual} disabled={!manualUrl.trim()}>
                      Analyze
                    </Button>
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Recent Notion pages
                    </div>
                    {loadingPages ? (
                      <div className="flex justify-center py-6 text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin" />
                      </div>
                    ) : pages.length === 0 ? (
                      <p className="py-2 text-xs text-muted-foreground">
                        No pages found. In Notion, share your meeting-notes page with the Operator integration.
                      </p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
                        {pages.map((pg) => (
                          <button
                            key={pg.id}
                            onClick={() => analyze(pg.id, pg.title)}
                            className="flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left text-sm transition last:border-b-0 hover:bg-accent"
                          >
                            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">{pg.title}</span>
                            {pg.last_edited && (
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {fmtDate(pg.last_edited)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {(err || pageErr) && <p className="text-sm text-red-600">{err || pageErr}</p>}
            </>
          )}
        </div>
      ) : (
        <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <Label>Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <div>
            <Label>Attendees</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {members.map((m) => {
                const on = attendeeIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setAttendeeIds((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs transition",
                      on
                        ? "border-primary bg-primary/12 text-primary"
                        : "border-border text-muted-foreground hover:border-foreground",
                    )}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label>Action items</Label>
              <span className="text-[11px] text-muted-foreground">
                {assignedCount} will be assigned as task{assignedCount === 1 ? "" : "s"}
              </span>
            </div>
            {rows.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">No action items were found in this meeting.</p>
            ) : (
              <div className="mt-1 flex flex-col gap-2">
                {rows.map((row, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg border border-border p-2 transition",
                      !row.include && "opacity-50",
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={row.include}
                        onChange={(e) => patchRow(i, { include: e.target.checked })}
                        className="mt-1.5 h-4 w-4 shrink-0 accent-primary"
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Input
                          value={row.title}
                          onChange={(e) => patchRow(i, { title: e.target.value })}
                          className="text-sm"
                        />
                        {row.detail && (
                          <p className="line-clamp-2 text-[11px] text-muted-foreground">{row.detail}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={row.member_id ?? ""}
                            onChange={(e) => patchRow(i, { member_id: e.target.value || null })}
                            className="rounded-lg border border-border bg-card px-2 py-1 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                                {m.is_owner ? " (You)" : m.member_type === "advisor" ? " · Advisor" : ""}
                              </option>
                            ))}
                          </select>
                          <Input
                            type="date"
                            value={row.due ?? ""}
                            onChange={(e) => patchRow(i, { due: e.target.value || null })}
                            className="w-auto text-xs"
                          />
                          {row.owner_name && !row.member_id && (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400">
                              said: {row.owner_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          {err && <p className="text-sm text-red-600">{err}</p>}

          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep("pick")}>
              Back
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={copyForEmail} title="Copy the tasks + summary to paste into an email">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy for email"}
              </Button>
              <Button onClick={doImport} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Import meeting{assignedCount > 0 ? ` + ${assignedCount} task${assignedCount === 1 ? "" : "s"}` : ""}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function MeetingsView({ canManage, members }: { canManage: boolean; members: TeamMember[] }) {
  const [meetings, setMeetings] = useState<TeamMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [brief, setBrief] = useState<{
    open: boolean;
    loading: boolean;
    meeting: { title: string; date: string; summary: string };
    tasks: BriefTask[];
    recipients: { name: string; email: string }[];
  }>({ open: false, loading: false, meeting: { title: "", date: "", summary: "" }, tasks: [], recipients: [] });

  async function refresh(): Promise<TeamMeeting[]> {
    const m = await listTeamMeetingsAction();
    setMeetings(m);
    setLoading(false);
    return m;
  }
  useEffect(() => {
    refresh();
  }, []);

  const active = meetings.find((m) => m.id === activeId) ?? null;

  async function startReview() {
    setStarting(true);
    const today = new Date();
    const title = `Daily review — ${today.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    const r = await createTeamMeetingAction({
      title,
      meeting_date: today.toISOString(),
      attendee_ids: members.map((m) => m.id),
    });
    setStarting(false);
    if ("ok" in r && r.ok) {
      await refresh();
      setActiveId(r.meeting.id);
    }
  }

  async function remove(m: TeamMeeting) {
    if (!window.confirm(`Delete "${m.title}" and its captured decisions?`)) return;
    setMeetings((prev) => prev.filter((x) => x.id !== m.id));
    await deleteTeamMeetingAction(m.id);
  }

  /** Open the email brief for a saved meeting — fetch its assigned tasks + resolve
   *  attendee emails (excluding you), then hand it to the EmailBriefDialog. */
  async function openEmailBrief(m: TeamMeeting) {
    const recipients = m.attendee_ids
      .map((id) => members.find((mem) => mem.id === id))
      .filter((mem): mem is TeamMember => !!mem && !mem.is_owner && !!mem.email && !!mem.email.trim())
      .map((mem) => ({ name: mem.name, email: mem.email.trim() }));
    setBrief({
      open: true,
      loading: true,
      meeting: { title: m.title, date: m.meeting_date, summary: m.notes ?? "" },
      tasks: [],
      recipients,
    });
    const rows = await listMeetingAssignmentsAction(m.id);
    setBrief((prev) => ({
      ...prev,
      loading: false,
      tasks: rows.map((a) => ({ title: a.title, assignee: a.member_name || null, due: a.deadline })),
    }));
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  // Live meeting workspace — walk the board, capture, assign, decide.
  if (active) {
    return (
      <MeetingWorkspace
        meeting={active}
        members={members}
        canManage={canManage}
        onExit={() => {
          setActiveId(null);
          refresh();
        }}
        onMeetingChanged={refresh}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Run your standups and reviews off the live board — tick items, capture decisions, and assign action items that
          remind themselves.
        </p>
        {canManage && (
          <div className="flex shrink-0 gap-2">
            <Button size="sm" variant="secondary" onClick={() => setImporting(true)}>
              <Sparkles className="h-4 w-4" /> Import from Notion
            </Button>
            <Button size="sm" onClick={startReview} disabled={starting}>
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start daily review
            </Button>
          </div>
        )}
      </div>

      {meetings.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
          <NotebookPen className="h-9 w-9 opacity-40" />
          <p className="max-w-sm text-sm">
            No reviews yet. Start a daily review to walk the board with your team, capture decisions, and hand out action
            items.
          </p>
          {canManage && (
            <Button size="sm" onClick={startReview} disabled={starting}>
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start daily review
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Past reviews</div>
          {meetings.map((m) => (
            <Card key={m.id} className="group flex items-start gap-3 p-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <NotebookPen className="h-4 w-4" />
              </div>
              <button className="min-w-0 flex-1 text-left" onClick={() => setActiveId(m.id)}>
                <div className="truncate text-sm font-medium">{m.title}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <CalendarDays className="h-3 w-3" /> {fmtDate(m.meeting_date)}
                  {m.attendee_names.length > 0 && <span>· {m.attendee_names.join(", ")}</span>}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {m.task_rollup && m.task_rollup.total > 0 && (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground">
                        <ListChecks className="h-3 w-3" />
                        {m.task_rollup.total} task{m.task_rollup.total === 1 ? "" : "s"}
                      </span>
                      {m.task_rollup.done > 0 && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                          {m.task_rollup.done} done
                        </span>
                      )}
                      {m.task_rollup.open > 0 && (
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 dark:text-sky-400">
                          {m.task_rollup.open} open
                        </span>
                      )}
                    </>
                  )}
                  {m.decisions.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground">
                      <Gavel className="h-3 w-3" />
                      {m.decisions.length} decision{m.decisions.length === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
              </button>
              {canManage && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => openEmailBrief(m)}
                    title="Email the action items + summary to the team"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 opacity-0 transition group-hover:opacity-100"
                    onClick={() => remove(m)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <NotionImportDialog
        open={importing}
        members={members}
        onClose={() => setImporting(false)}
        onImported={refresh}
      />

      <EmailBriefDialog
        open={brief.open}
        loading={brief.loading}
        meeting={brief.meeting}
        tasks={brief.tasks}
        recipients={brief.recipients}
        onClose={() => setBrief((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
