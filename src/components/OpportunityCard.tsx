import { decideOpportunity } from "@/app/actions";
import { APPLIANCES, totalMinutes, type ApplianceKey } from "@/lib/config";

type Opp = {
  id: string;
  appliance: string;
  reason: string;
  confidence: number;
  sourceQuote: string;
  status: string;
};

function applianceInfo(key: string) {
  return key in APPLIANCES ? APPLIANCES[key as ApplianceKey] : null;
}

export function OpportunityCard({ opp }: { opp: Opp }) {
  const info = applianceInfo(opp.appliance);
  const pct = Math.round(opp.confidence * 100);
  const tone =
    opp.confidence >= 0.75 ? "bg-green-100 text-green-900" : opp.confidence >= 0.45 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700";

  return (
    <div
      className={`rounded-lg border bg-white p-4 ${
        opp.status === "accepted" ? "border-green-300" : opp.status === "dismissed" ? "border-slate-200 opacity-60" : "border-slate-200"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{info?.label ?? opp.appliance}</span>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${tone}`}>{pct}% confidence</span>
        {info && (
          <span className="text-xs text-slate-500">
            ~{totalMinutes(opp.appliance as ApplianceKey)} min print + post-process
            {!info.sameDayEligible && " · not same-day"}
          </span>
        )}
        {opp.status !== "pending" && (
          <span className="ml-auto text-xs uppercase tracking-wide text-slate-500">{opp.status}</span>
        )}
      </div>
      <p className="mt-2 text-sm">{opp.reason}</p>
      <blockquote className="mt-2 border-l-2 border-slate-300 pl-3 text-sm italic text-slate-600">
        “{opp.sourceQuote}”
      </blockquote>
      <div className="mt-3 flex gap-2">
        {opp.status === "pending" ? (
          <>
            <form action={decideOpportunity.bind(null, opp.id, "accepted")}>
              <button className="rounded-md bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700">
                Accept
              </button>
            </form>
            <form action={decideOpportunity.bind(null, opp.id, "dismissed")}>
              <button className="rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
                Dismiss
              </button>
            </form>
          </>
        ) : (
          <form action={decideOpportunity.bind(null, opp.id, "pending")}>
            <button className="text-xs text-blue-700 hover:underline">Undo</button>
          </form>
        )}
      </div>
    </div>
  );
}
