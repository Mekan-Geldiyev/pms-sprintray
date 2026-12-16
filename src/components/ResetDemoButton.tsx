"use client";

import { useTransition } from "react";
import { resetDemo } from "@/app/actions";

export function ResetDemoButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm("Reset all demo data? Notes, print jobs and bookings will be replaced with fresh data for today.")) return;
        startTransition(() => resetDemo());
      }}
      className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-60"
    >
      {pending ? "Resetting…" : "Reset demo data"}
    </button>
  );
}
