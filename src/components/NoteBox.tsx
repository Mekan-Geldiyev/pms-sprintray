"use client";

import { useActionState, useRef } from "react";
import { analyzeNote, type AnalyzeNoteState } from "@/app/actions";

const SAMPLE_NOTE =
  "Pt in for broken retainer, says lower Hawley snapped last week. Also notes jaw tightness in the morning and partner reports grinding. Mild wear on incisal edges. Discussed options; pt open to a night guard.";

export function NoteBox({ patientId }: { patientId: string }) {
  const [state, formAction, pending] = useActionState<AnalyzeNoteState, FormData>(
    analyzeNote.bind(null, patientId),
    { status: "idle" },
  );
  const textRef = useRef<HTMLTextAreaElement>(null);

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <label htmlFor="note" className="font-medium">
          New clinical note
        </label>
        <button
          type="button"
          className="text-xs text-blue-700 hover:underline"
          onClick={() => {
            if (textRef.current) textRef.current.value = SAMPLE_NOTE;
          }}
        >
          Insert sample note
        </button>
      </div>
      <textarea
        id="note"
        name="note"
        ref={textRef}
        rows={6}
        required
        placeholder="Paste or type the clinical note (synthetic data only)…"
        className="w-full rounded-md border border-slate-300 p-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {pending ? "Reading note with Claude…" : "Save & find printable treatment"}
        </button>
        <Status state={state} pending={pending} />
      </div>
    </form>
  );
}

function Status({ state, pending }: { state: AnalyzeNoteState; pending: boolean }) {
  if (pending || state.status === "idle") return null;
  if (state.status === "error") {
    return <p className="text-sm text-red-700">{state.message}</p>;
  }
  const dropped =
    state.droppedUnquoted > 0
      ? ` (${state.droppedUnquoted} dropped: quote not found in note)`
      : "";
  return (
    <p className="text-sm text-slate-600">
      {state.found === 0
        ? `No printable treatment found${dropped}.`
        : `Found ${state.found} opportunit${state.found === 1 ? "y" : "ies"}${dropped}. Review below.`}
    </p>
  );
}
