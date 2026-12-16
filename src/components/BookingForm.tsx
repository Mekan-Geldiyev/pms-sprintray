"use client";

import { useActionState } from "react";
import { bookSeatAppointment, type BookState } from "@/app/actions";

export type SlotOption = { chair: string; date: string; time: string; label: string };

type Props = {
  jobId: string;
  chairs: readonly string[];
  times: { value: string; label: string }[];
  /** Earliest valid slot, computed on the server when the page rendered. */
  earliest: SlotOption | null;
  earliestNote: string;
};

export function BookingForm({ jobId, chairs, times, earliest, earliestNote }: Props) {
  const [state, formAction, pending] = useActionState<BookState, FormData>(
    bookSeatAppointment.bind(null, jobId),
    { status: "idle" },
  );

  return (
    <div className="mt-3 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="font-medium">Book seat appointment</div>
      <p className="text-slate-600">{earliestNote}</p>

      {earliest && (
        <QuickBook formAction={formAction} pending={pending} slot={earliest} label="Book earliest" />
      )}

      <form action={formAction} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-xs text-slate-500">
          Date
          <input
            type="date"
            name="date"
            required
            defaultValue={earliest?.date}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900"
          />
        </label>
        <label className="flex flex-col text-xs text-slate-500">
          Time
          <select
            name="time"
            defaultValue={earliest?.time}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900"
          >
            {times.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs text-slate-500">
          Chair
          <select
            name="chair"
            defaultValue={earliest?.chair}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900"
          >
            {chairs.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <button
          disabled={pending}
          className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {pending ? "Checking…" : "Check & book"}
        </button>
      </form>

      {state.status === "rejected" && (
        <div className="rounded border border-red-200 bg-red-50 p-2 text-red-900">
          <p>{state.message}</p>
          {state.suggestion ? (
            <QuickBook
              formAction={formAction}
              pending={pending}
              slot={{ ...state.suggestion, label: "" }}
              label={`Book next valid slot: ${state.suggestion.label}`}
            />
          ) : (
            <p className="mt-1">No valid slot in the next week.</p>
          )}
        </div>
      )}
    </div>
  );
}

function QuickBook({
  formAction,
  pending,
  slot,
  label,
}: {
  formAction: (fd: FormData) => void;
  pending: boolean;
  slot: SlotOption;
  label: string;
}) {
  return (
    <form action={formAction} className="mt-1 flex items-center gap-2">
      <input type="hidden" name="chair" value={slot.chair} />
      <input type="hidden" name="date" value={slot.date} />
      <input type="hidden" name="time" value={slot.time} />
      <button
        disabled={pending}
        className="rounded-md bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-60"
      >
        {label}
      </button>
      {slot.label && <span className="text-slate-700">{slot.label}</span>}
    </form>
  );
}
