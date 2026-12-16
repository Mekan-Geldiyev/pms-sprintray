"use client";

import { useActionState } from "react";
import { bookSeatAppointment, type BookState } from "@/app/actions";

type Slot = { chair: string; date: string; time: string };

/** One-click booking of a precomputed slot. If it was taken meanwhile, offers the next one. */
export function QuickBookButton({ jobId, slot, label }: { jobId: string; slot: Slot; label: string }) {
  const [state, formAction, pending] = useActionState<BookState, FormData>(
    bookSeatAppointment.bind(null, jobId),
    { status: "idle" },
  );
  const current = state.status === "rejected" && state.suggestion ? state.suggestion : slot;

  if (state.status === "booked") return <span className="text-sm text-green-700">Booked</span>;

  return (
    <div className="space-y-1">
      {state.status === "rejected" && <p className="text-xs text-red-700">{state.message}</p>}
      {state.status === "rejected" && !state.suggestion ? (
        <p className="text-xs text-slate-600">No valid slot in the next week.</p>
      ) : (
        <form action={formAction}>
          <input type="hidden" name="chair" value={current.chair} />
          <input type="hidden" name="date" value={current.date} />
          <input type="hidden" name="time" value={current.time} />
          <button
            disabled={pending}
            className="rounded-md bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-60"
          >
            {pending
              ? "Booking…"
              : state.status === "rejected" && state.suggestion
                ? `Book ${state.suggestion.label}`
                : label}
          </button>
        </form>
      )}
    </div>
  );
}
