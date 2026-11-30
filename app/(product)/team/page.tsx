"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Mail,
  Pencil,
  Trash2,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { PageHeader, PageBody } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import {
  createTeamMemberAction,
  deleteTeamMemberAction,
  inviteTeamMemberAction,
  listAssignmentsAction,
  getMemberWorkloadsAction,
  getSeatUsageAction,
  listInvitesAction,
  listTeamMembersAction,
  setMemberPageAccessAction,
  setTeamMemberOrgAction,
  updateTeamMemberAction,
} from "@/app/actions";
import { MEMBER_DEFAULT_KEYS, MEMBER_TOGGLEABLE } from "@/lib/access/pages";
import type { MemberType, TeamAssignment, TeamMember, TeamRole } from "@/lib/types";
import { GoalsView } from "./goals-view";
import { DocsView } from "@/components/team/docs-view";
import { CalendarView } from "@/components/team/calendar-view";
import { MeetingsView } from "@/components/team/meetings-view";
import { OperatingBoard } from "@/components/team/operating-board";

const ACCENTS = ["indigo", "sky", "emerald", "amber", "rose", "violet", "slate"] as const;
const ACCENT_BG: Record<string, string> = {
  indigo: "bg-indigo-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  slate: "bg-slate-500",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
}

function Avatar({ member, size = "md" }: { member: Pick<TeamMember, "name" | "emoji" | "accent">; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-8 w-8 text-xs" : "h-11 w-11 text-sm";
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        dim,
        ACCENT_BG[member.accent] ?? ACCENT_BG.indigo,
      )}
    >
      {member.emoji || initials(member.name) || "?"}
    </div>
  );
}

// ── Member dialog ───────────────────────────────────────────────────────────

type MemberDraft = {
  name: string;
  role_title: string;
  email: string;
  description: string;
  skills: string;
  birthday: string;
  emoji: string;
  accent: string;
  team_role: TeamRole;
  manager_id: string;
  member_type: MemberType;
};

const EMPTY_MEMBER: MemberDraft = {
  name: "",
  role_title: "",
  email: "",
  description: "",
  skills: "",
  birthday: "",
  emoji: "",
  accent: "indigo",
  team_role: "contributor",
  manager_id: "",
  member_type: "teammate",
};

/** Owner-toggleable pages, grouped for the access editor (Operator Lite). */
const ACCESS_GROUPS: { title: string; items: typeof MEMBER_TOGGLEABLE }[] = (() => {
  const order = ["Command", "Create", "Intelligence", "Setup"];
  const byGroup = new Map<string, typeof MEMBER_TOGGLEABLE>();
  for (const p of MEMBER_TOGGLEABLE) {
    const arr = byGroup.get(p.group) ?? [];
    arr.push(p);
    byGroup.set(p.group, arr);
  }
  return order.filter((g) => byGroup.has(g)).map((g) => ({ title: g, items: byGroup.get(g)! }));
})();

function MemberDialog({
  open,
  member,
  allMembers,
  onClose,
  onSaved,
}: {
  open: boolean;
  member: TeamMember | null;
  allMembers: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const managers = useMemo(
    () => allMembers.filter((mm) => mm.team_role === "manager" && mm.id !== member?.id),
    [allMembers, member],
  );
  const [draft, setDraft] = useState<MemberDraft>(EMPTY_MEMBER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendInvite, setSendInvite] = useState(true);
  // Operator Lite: the pages this teammate can open. Defaults until the owner edits.
  const [pageAccess, setPageAccess] = useState<Set<string>>(new Set(MEMBER_DEFAULT_KEYS));
  const [result, setResult] = useState<{ accept_url: string; note?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResult(null);
    setCopied(false);
    setSendInvite(true);
    setDraft(
      member
        ? {
            name: member.name,
            role_title: member.role_title,
            email: member.email,
            description: member.description,
            skills: member.skills.join(", "),
            birthday: member.birthday,
            emoji: member.emoji,
            accent: member.accent || "indigo",
            team_role: member.team_role,
            manager_id: member.manager_id ?? "",
            member_type: member.member_type,
          }
        : EMPTY_MEMBER,
    );
    setPageAccess(
      new Set(member?.page_access && member.page_access.length ? member.page_access : MEMBER_DEFAULT_KEYS),
    );
  }, [open, member]);

  async function save() {
    if (!draft.name.trim()) {
      setError("A name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    const isAdvisor = draft.member_type === "advisor";
    const payload = {
      name: draft.name,
      role_title: draft.role_title,
      email: draft.email,
      description: draft.description,
      skills: draft.skills.split(",").map((s) => s.trim()).filter(Boolean),
      birthday: draft.birthday,
      emoji: draft.emoji,
      accent: draft.accent,
      member_type: draft.member_type,
    };

    // New member + invite → create the profile AND send a join invite. Advisors are
    // external network — a profile only, no workspace invite.
    if (!member && sendInvite && !isAdvisor) {
      if (!draft.email.trim()) {
        setSaving(false);
        setError("An email is required to send an invite.");
        return;
      }
      const r = await inviteTeamMemberAction({ email: draft.email, profile: payload });
      setSaving(false);
      if ("ok" in r && r.ok) {
        onSaved();
        if (r.emailed) onClose();
        else setResult({ accept_url: r.accept_url, note: r.note }); // show the link to share
      } else {
        setError("error" in r ? r.error : "Couldn't send the invite.");
      }
      return;
    }

    if (member) {
      // Save the profile, then (teammates only) the org role/manager.
      const r = await updateTeamMemberAction(member.id, payload);
      if (!("ok" in r) || !r.ok) {
        setSaving(false);
        setError("error" in r ? r.error : "Couldn't save.");
        return;
      }
      if (!isAdvisor) {
        const orgRes = await setTeamMemberOrgAction(member.id, {
          team_role: draft.team_role,
          manager_id: draft.team_role === "manager" ? null : draft.manager_id || null,
        });
        if (!("ok" in orgRes) || !orgRes.ok) {
          setSaving(false);
          setError("error" in orgRes ? orgRes.error : "Saved the profile, but couldn't update the role.");
          return;
        }
        // Operator Lite page access (best-effort — don't block the profile save on it).
        const accessRes = await setMemberPageAccessAction(member.id, [...pageAccess]);
        if (!("ok" in accessRes) || !accessRes.ok) {
          setSaving(false);
          setError("error" in accessRes ? accessRes.error : "Saved the profile, but couldn't update page access.");
          return;
        }
      }
      setSaving(false);
      onSaved();
      onClose();
      return;
    }

    const r = await createTeamMemberAction(payload);
    setSaving(false);
    if ("ok" in r && r.ok) {
      onSaved();
      onClose();
    } else {
      setError("error" in r ? r.error : "Couldn't save.");
    }
  }

  const isAdvisor = draft.member_type === "advisor";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={member ? (isAdvisor ? "Edit advisor" : "Edit team member") : "Add to your team"}
    >
      <div className="flex flex-col gap-3">
        <div>
          <Label>Type</Label>
          <Segmented
            options={[
              { value: "teammate", label: "Teammate" },
              { value: "advisor", label: "Advisor" },
            ]}
            value={draft.member_type}
            onChange={(v) => setDraft({ ...draft, member_type: v as MemberType })}
          />
          <p className="mt-1 text-[12px] text-muted-foreground">
            {isAdvisor
              ? "A strategic advisor in your network — for advice, intros, and startup-level tasks. They don't get workspace access."
              : "A teammate who works in the platform on day-to-day operations."}
          </p>
        </div>
        <div className="flex gap-3">
          <div className="w-20">
            <Label>Emoji</Label>
            <Input
              value={draft.emoji}
              onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
              placeholder="🙂"
              maxLength={4}
            />
          </div>
          <div className="flex-1">
            <Label>Name *</Label>
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Jordan Rivera" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{isAdvisor ? "Advisory focus" : "Role"}</Label>
            <Input
              value={draft.role_title}
              onChange={(e) => setDraft({ ...draft, role_title: e.target.value })}
              placeholder={isAdvisor ? "GTM Advisor · ex-Stripe" : "Marketing Lead"}
            />
          </div>
          <div>
            <Label>Email</Label>
            <Input
              type="email"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              placeholder="jordan@company.com"
            />
          </div>
        </div>
        <div>
          <Label>
            {isAdvisor ? "How they help + their network (the AI reads this)" : "What they do (the AI reads this as context)"}
          </Label>
          <Textarea
            rows={3}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder={
              isAdvisor
                ? "Ex-Stripe VP Sales. Can open doors to enterprise buyers and Series A investors; sharp on GTM + pricing."
                : "Owns paid + organic growth; runs the content calendar and weekly reporting."
            }
          />
        </div>
        <div>
          <Label>{isAdvisor ? "Areas of expertise (comma-separated)" : "Skills (comma-separated)"}</Label>
          <Input
            value={draft.skills}
            onChange={(e) => setDraft({ ...draft, skills: e.target.value })}
            placeholder={isAdvisor ? "fundraising, GTM, enterprise sales" : "copywriting, paid ads, analytics"}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Birthday</Label>
            <Input type="date" value={draft.birthday} onChange={(e) => setDraft({ ...draft, birthday: e.target.value })} />
          </div>
          <div>
            <Label>Color</Label>
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setDraft({ ...draft, accent: a })}
                  className={cn(
                    "h-6 w-6 rounded-full ring-offset-2 ring-offset-background transition",
                    ACCENT_BG[a],
                    draft.accent === a && "ring-2 ring-foreground",
                  )}
                  aria-label={a}
                />
              ))}
            </div>
          </div>
        </div>
        {member && !isAdvisor && (
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <div>
              <Label>Team role</Label>
              <Segmented
                options={[
                  { value: "contributor", label: "Contributor" },
                  { value: "manager", label: "Manager" },
                ]}
                value={draft.team_role}
                onChange={(v) => setDraft({ ...draft, team_role: v as TeamRole })}
              />
            </div>
            {draft.team_role === "contributor" && (
              <div>
                <Label>Reports to</Label>
                <Select value={draft.manager_id} onChange={(e) => setDraft({ ...draft, manager_id: e.target.value })}>
                  <option value="">Owner (you)</option>
                  {managers.map((mm) => (
                    <option key={mm.id} value={mm.id}>
                      {mm.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        {member && !isAdvisor && (
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between">
              <Label>Operator Lite — page access</Label>
              {!member.linked && (
                <span className="text-[11px] text-muted-foreground">Applies when they join</span>
              )}
            </div>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              They get the same app as you, scoped to their own data — with just these pages.
            </p>
            <div className="mt-2.5 space-y-2.5">
              {ACCESS_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70">
                    {group.title}
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
                    {group.items.map((p) => (
                      <label key={p.key} className="flex cursor-pointer items-center gap-2 text-[13px]">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5"
                          checked={pageAccess.has(p.key)}
                          onChange={(e) =>
                            setPageAccess((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(p.key);
                              else next.delete(p.key);
                              return next;
                            })
                          }
                        />
                        <span className="flex-1">{p.label}</span>
                        {p.member === "default" && (
                          <span className="text-[10px] text-muted-foreground/70">default</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {!member && !result && !isAdvisor && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={sendInvite}
              onChange={(e) => setSendInvite(e.target.checked)}
              className="h-4 w-4"
            />
            <Mail className="h-4 w-4 text-muted-foreground" />
            Email them an invite to join the workspace
          </label>
        )}

        {result ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
            <p className="text-sm text-muted-foreground">
              {result.note ?? "Invite created — share this link so they can join:"}
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={result.accept_url} className="text-xs" onFocus={(e) => e.target.select()} />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.accept_url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                  } catch {
                    /* ignore */
                  }
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button onClick={onClose}>Done</Button>
            </div>
          </div>
        ) : (
          <>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={save} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {member ? "Save" : sendInvite ? "Send invite" : "Add member"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

type View = "board" | "meetings" | "docs" | "goals" | "calendar" | "roster";

export default function TeamPage() {
  const [view, setView] = useState<View>("board");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  // Roster-only data, loaded the first time the Roster tab is opened (keeps the
  // default Board landing fast — no upfront fan-out of workload/seat/invite reads).
  const [rosterReady, setRosterReady] = useState(false);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [assignments, setAssignments] = useState<TeamAssignment[]>([]);
  const [invites, setInvites] = useState<{ id: string; member_id: string; accept_url: string }[]>([]);
  const [workloads, setWorkloads] = useState<Record<string, { openTasks: number; hasEmail: boolean }>>({});
  const [seats, setSeats] = useState<{ used: number; included: number; enforced: boolean; canAdd: boolean } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [memberDialog, setMemberDialog] = useState<{ open: boolean; member: TeamMember | null }>({
    open: false,
    member: null,
  });

  async function loadMembers() {
    setMembers(await listTeamMembersAction());
    setLoading(false);
  }

  async function loadRoster() {
    setRosterLoading(true);
    const [a, inv, wl, st] = await Promise.all([
      listAssignmentsAction(),
      listInvitesAction(),
      getMemberWorkloadsAction(),
      getSeatUsageAction(),
    ]);
    setAssignments(a);
    setInvites(inv);
    setWorkloads(wl);
    setSeats(st);
    setRosterReady(true);
    setRosterLoading(false);
  }

  useEffect(() => {
    loadMembers();
  }, []);

  // Fetch the roster extras lazily the first time the tab is shown.
  useEffect(() => {
    if (view === "roster" && !rosterReady && !rosterLoading) void loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, rosterReady]);

  /** After a member change, refresh the roster (members + extras if loaded). */
  async function refreshRoster() {
    await loadMembers();
    if (rosterReady) await loadRoster();
  }

  const inviteByMember = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of invites) map.set(i.member_id, i.accept_url);
    return map;
  }, [invites]);

  async function copyInviteLink(memberId: string) {
    const url = inviteByMember.get(memberId);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(memberId);
      setTimeout(() => setCopiedId(null), 1400);
    } catch {
      /* ignore */
    }
  }

  async function removeMember(m: TeamMember) {
    if (!confirm(`Remove ${m.name} from the team? Their handoffs will be deleted too.`)) return;
    await deleteTeamMemberAction(m.id);
    refreshRoster();
  }

  const teammates = members.filter((m) => m.member_type !== "advisor");
  const advisors = members.filter((m) => m.member_type === "advisor");

  const renderMemberCard = (m: TeamMember) => {
    const open = assignments.filter((a) => a.member_id === m.id && a.status !== "done").length;
    return (
      <Card key={m.id} className="group flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <Avatar member={m} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold">{m.name}</span>
              {m.is_owner ? (
                <span className="shrink-0 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  You
                </span>
              ) : m.member_type === "advisor" ? (
                <span className="shrink-0 rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                  Advisor
                </span>
              ) : (
                m.team_role === "manager" && (
                  <span className="shrink-0 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    Manager
                  </span>
                )
              )}
              {m.status === "invited" && (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  Invited
                </span>
              )}
            </div>
            <div className="truncate text-sm text-muted-foreground">{m.role_title || "—"}</div>
            {m.manager_name && (
              <div className="truncate text-xs text-muted-foreground">↳ reports to {m.manager_name}</div>
            )}
            {m.linked && !m.is_owner && m.member_type !== "advisor" && (
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                <span className="rounded-full bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  Operator Lite
                </span>
                <span>{workloads[m.id]?.openTasks ?? 0} open</span>
                <span>· email {workloads[m.id]?.hasEmail ? "connected" : "not connected"}</span>
              </div>
            )}
          </div>
          <div className="flex gap-0.5 opacity-0 transition group-hover:opacity-100">
            <Button variant="ghost" size="icon" onClick={() => setMemberDialog({ open: true, member: m })}>
              <Pencil className="h-4 w-4 text-muted-foreground" />
            </Button>
            {!m.is_owner && (
              <Button variant="ghost" size="icon" onClick={() => removeMember(m)}>
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </div>
        </div>
        {m.description && <p className="line-clamp-3 text-sm text-muted-foreground">{m.description}</p>}
        {m.skills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {m.skills.map((s) => (
              <span key={s} className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {s}
              </span>
            ))}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="truncate">
            {m.member_type === "advisor"
              ? "Strategic advisor"
              : open > 0
                ? `${open} open task${open === 1 ? "" : "s"}`
                : "No open tasks"}
          </span>
          {m.status === "invited" && inviteByMember.has(m.id) ? (
            <button
              type="button"
              onClick={() => copyInviteLink(m.id)}
              className="inline-flex shrink-0 items-center gap-1 text-primary hover:underline"
            >
              {copiedId === m.id ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              {copiedId === m.id ? "Copied" : "Invite link"}
            </button>
          ) : (
            m.email && <span className="truncate">{m.email}</span>
          )}
        </div>
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        title="Team"
        description="Your team's operating board — projects, meetings, goals, and who's doing what."
        actions={
          <div className="flex items-center gap-2">
            <Segmented
              options={[
                { value: "board", label: "Board" },
                { value: "meetings", label: "Meetings" },
                { value: "goals", label: "Goals" },
                { value: "docs", label: "Docs" },
                { value: "calendar", label: "Calendar" },
                { value: "roster", label: "Roster" },
              ]}
              value={view}
              onChange={(v) => setView(v as View)}
            />
            {view === "roster" && (
              <div className="flex items-center gap-2.5">
                {seats && seats.included > 0 && (
                  <span
                    className={cn(
                      "text-[12px] tabular-nums",
                      seats.enforced && seats.used >= seats.included
                        ? "font-medium text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground",
                    )}
                    title="Team seats used on your plan"
                  >
                    {seats.used}/{seats.included} seats
                  </span>
                )}
                <Button size="sm" onClick={() => setMemberDialog({ open: true, member: null })}>
                  <UserPlus className="h-4 w-4" /> Add member
                </Button>
              </div>
            )}
          </div>
        }
      />
      <PageBody className="max-w-6xl">
        {loading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : view === "board" ? (
          <OperatingBoard members={members} canManage />
        ) : view === "meetings" ? (
          <MeetingsView canManage members={members} />
        ) : view === "goals" ? (
          <GoalsView members={members} />
        ) : view === "docs" ? (
          <DocsView canManage isOwner />
        ) : view === "calendar" ? (
          <CalendarView canManage members={members} googleCalendar />
        ) : rosterLoading && !rosterReady ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : members.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-3 text-center text-muted-foreground">
            <UsersRound className="h-10 w-10 opacity-40" />
            <p className="max-w-sm text-sm">
              Add your team members and the Executive and Boardroom will understand who does what — then hand off
              projects, tasks, and notes with deadlines.
            </p>
            <Button onClick={() => setMemberDialog({ open: true, member: null })}>
              <UserPlus className="h-4 w-4" /> Add your first member
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {teammates.length > 0 && (
              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Team · {teammates.length}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {teammates.map(renderMemberCard)}
                </div>
              </div>
            )}
            {advisors.length > 0 && (
              <div>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Advisors · {advisors.length}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {advisors.map(renderMemberCard)}
                </div>
              </div>
            )}
          </div>
        )}
      </PageBody>

      <MemberDialog
        open={memberDialog.open}
        member={memberDialog.member}
        allMembers={members}
        onClose={() => setMemberDialog({ open: false, member: null })}
        onSaved={refreshRoster}
      />
    </>
  );
}
