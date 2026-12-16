"use client";

import { useState, useTransition } from "react";
import { reanalyzeNote } from "@/app/actions";

export function ReanalyzeButton({ noteId, label }: { noteId: string; label: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await reanalyzeNote(noteId);
            if (res.error) setError(res.error);
          })
        }
        className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 disabled:opacity-60"
      >
        {pending ? "Reading…" : label}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
