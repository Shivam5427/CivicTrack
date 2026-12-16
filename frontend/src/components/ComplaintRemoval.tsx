import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/civic";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDelete, apiGet, errorMessage } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import type { ComplaintRemoval, ComplaintRemoveIn } from "@/lib/types";

/** Admin-only: permanently remove a complaint with a mandatory reason (kept in the audit log). */
export function RemoveComplaintPanel({ id, code }: { id: string; code: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: () => apiDelete<ComplaintRemoval>(`/complaints/${id}`, { reason } satisfies ComplaintRemoveIn),
    onSuccess: () => {
      toast.success(`${code} removed`);
      ["complaints", "dashboard", "ward-scorecards", "complaint-removals"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      qc.removeQueries({ queryKey: ["complaint", id] });
      navigate("/complaints");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Panel title="Remove complaint" testId="remove-complaint-panel">
      <p className="text-sm text-slate-600">Use for spam, duplicates or abusive entries. This permanently deletes it; the reason stays in the removal log.</p>
      <Button variant="destructive" className="mt-3 w-full" onClick={() => setOpen(true)} data-testid="remove-complaint-button"><Trash2 className="size-4" />Remove complaint</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="remove-complaint-dialog">
          <DialogHeader>
            <DialogTitle>Remove {code}?</DialogTitle>
            <DialogDescription>The complaint, its photos, comments and history will be deleted. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <Textarea data-testid="remove-reason-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for removal (required, at least 5 characters)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} data-testid="remove-cancel-button">Cancel</Button>
            <Button variant="destructive" disabled={reason.trim().length < 5 || remove.isPending} onClick={() => remove.mutate()} data-testid="remove-confirm-button">
              {remove.isPending ? "Removing…" : "Remove permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

export function RemovalLog() {
  const q = useQuery({ queryKey: ["complaint-removals"], queryFn: () => apiGet<ComplaintRemoval[]>("/complaints/removals/log") });
  const rows = q.data ?? [];
  return (
    <div className="mt-8">
      <Panel title="Removal log · administrators only" testId="removal-log">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500" data-testid="removal-log-empty">No complaints have been removed.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="py-3 text-sm" data-testid={`removal-log-item-${r.complaint_code}`}>
                <p className="font-semibold text-slate-900"><span className="font-mono text-xs text-slate-500">{r.complaint_code}</span> · {r.title}</p>
                <p className="text-slate-600">Reason: {r.reason}</p>
                <p className="text-xs text-slate-500">{r.removed_by_name ?? "Admin"} · {fmtDateTime(r.created_at)} · was {r.status_at_removal.replace("_", " ")}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
