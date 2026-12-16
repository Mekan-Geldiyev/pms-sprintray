import { connection } from "next/server";
import { countUnscheduled } from "@/lib/unscheduled";

/** Badge for the nav: how much accepted work still has no seat appointment. */
export async function UnscheduledCount() {
  await connection();
  const n = await countUnscheduled();
  if (n === 0) return null;
  return (
    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">{n}</span>
  );
}
