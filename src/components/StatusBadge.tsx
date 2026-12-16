import { STATUS_LABEL } from "@/lib/queue";

export function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    queued: "bg-slate-100 text-slate-700",
    printing: "bg-blue-100 text-blue-900",
    post_processing: "bg-purple-100 text-purple-900",
    ready: "bg-green-100 text-green-900",
  };
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls[status] ?? ""}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
