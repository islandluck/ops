"use client";

import { useEffect, useState } from "react";
import { Loader2, UserPlus, Users } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { listTeamMembersAction } from "@/app/actions";
import type { Task, TeamMember } from "@/lib/types";

/**
 * Hand a surfaced Approval Center task to a human teammate. Loads the roster on
 * open, lets the owner pick a member (+ optional note/deadline), and delegates via
 * the store (which creates a Team handoff and archives the task). The teammate then
 * sees it in their portal under "My tasks".
 */
export function AssignTeammateDialog({
  open,
  onClose,
  task,
  onAssigned,
}: {
  open: boolean;
  onClose: () => void;
  task: Task;
  onAssigned?: () => void;
}) {
  const { assignTaskToMember } = useStore();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [memberId, setMemberId] = useState("");
  const [note, setNote] = useState("");
  const [deadline, setDeadline] = useState("");

  useEffect(() => {
    if (!open) return;
    setNote("");
    setMembers(null);
    setMemberId("");
    setDeadline(task.due_at ? new Date(task.due_at).toISOString().slice(0, 10) : "");
    let alive = true;
    listTeamMembersAction()
      .then((rows) => {
        if (!alive) return;
        // Assignable = everyone on the roster except the owner's own entry and
        // anyone marked inactive.
        const assignable = rows.filter((m) => !m.is_owner && m.status !== "inactive");
        setMembers(assignable);
        setMemberId(assignable[0]?.id ?? "");
      })
      .catch(() => alive && setMembers([]));
    return () => {
      alive = false;
    };
  }, [open, task.id, task.due_at]);

  const chosen = members?.find((m) => m.id === memberId) ?? null;

  function assign() {
    if (!memberId || !chosen) return;
    assignTaskToMember(task.id, memberId, {
      note: note.trim() || undefined,
      deadline: deadline ? new Date(deadline).toISOString() : (task.due_at ?? null),
      memberName: chosen.name,
    });
    onClose();
    onAssigned?.();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Assign to a teammate"
      description="Hand this task to a team member. It leaves your Approval Center and lands in their portal under “My tasks”."
    >
      {members === null ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your team…
        </div>
      ) : members.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Users className="h-7 w-7 text-muted-foreground/50" />
          <p className="max-w-xs text-sm text-muted-foreground">
            No teammates yet. Add people in <span className="font-medium text-foreground">Team</span>, then you
            can hand tasks to them here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="rounded-lg border border-border bg-muted/30 p-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70">Task</p>
            <p className="mt-0.5 text-[13px] font-medium leading-snug">{task.title}</p>
          </div>
          <div>
            <Label>Assign to</Label>
            <Select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.role_title ? ` — ${m.role_title}` : ""}
                  {m.linked ? "" : " (not joined yet)"}
                </option>
              ))}
            </Select>
            {chosen && !chosen.linked && (
              <p className="mt-1 text-[11.5px] text-amber-600">
                {chosen.name} hasn’t joined their portal yet — they’ll see this once they accept their invite.
              </p>
            )}
          </div>
          <div>
            <Label>
              Note for them <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Context or what “done” looks like. The task details and any draft are included automatically."
            />
          </div>
          <div className="w-48">
            <Label>
              Deadline <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div className="mt-1 flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={assign} disabled={!memberId}>
              <UserPlus className="h-4 w-4" /> Assign
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
