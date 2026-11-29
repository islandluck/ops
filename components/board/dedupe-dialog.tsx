"use client";

import { Copy } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { DuplicateGroup } from "@/lib/filters";
import type { Agent } from "@/lib/types";

/**
 * Review + resolve duplicate requests. Groups are detected strictly (same agent
 * + near-identical title + overlapping systems, within 24h). The keeper is the
 * most recent; the rest are archived (recoverable) on confirm — never deleted,
 * never without the owner's click.
 */
export function DedupeDialog({
  open,
  onClose,
  groups,
  agentById,
  onResolve,
}: {
  open: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  agentById: Map<string, Agent>;
  onResolve: (ids: string[]) => void;
}) {
  const removableIds = groups.flatMap((g) => g.duplicateIds);
  const total = removableIds.length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      className="max-w-2xl"
      title="Review duplicate requests"
      description="Operator grouped tasks that look like the same request. Pick what to keep — nothing is removed until you choose."
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!total}
            onClick={() => {
              if (total) onResolve(removableIds);
            }}
          >
            Remove {total} duplicate{total === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      {groups.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">
          No duplicates found — everything in your queue looks unique.
        </p>
      ) : (
        <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-0.5">
          {groups.map((g) => {
            const agent = agentById.get(g.agent_id);
            return (
              <div key={g.id} className="overflow-hidden rounded-xl border border-border">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/70 bg-muted/40 px-3 py-2 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                    <Copy className="h-3.5 w-3.5" />
                    {g.tasks.length} near-identical
                  </span>
                  <span className="text-muted-foreground/40">·</span>
                  <span className="text-muted-foreground">
                    {agent?.emoji} {agent?.name ?? "Agent"}
                  </span>
                </div>
                {g.tasks.map((t, i) => {
                  const keep = t.id === g.keepId;
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5",
                        i > 0 && "border-t border-border/60",
                        !keep && "opacity-60",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-[13px] font-medium",
                            !keep && "line-through decoration-muted-foreground/50",
                          )}
                        >
                          {t.title}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                          Created {new Date(t.created_at).toLocaleString()}
                          {keep ? " · most recent" : ""}
                        </p>
                      </div>
                      {keep ? (
                        <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          ✓ Keep
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                          Will remove
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
          <p className="pt-1 text-[11.5px] leading-snug text-muted-foreground">
            Grouped by the same agent + near-identical title + overlapping systems, created within
            24h. Removed tasks are archived (recoverable), not deleted.
          </p>
        </div>
      )}
    </Dialog>
  );
}
