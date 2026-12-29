import { STATUSES, type Status } from "@/lib/types";

const STEPS = ["Order placed", "Restaurant accepted", "Preparing", "Out for delivery", "Delivered"];

export default function OrderTimeline({ status }: { status: Status }) {
  if (status === "CANCELLED") return <p className="warn">This order was cancelled.</p>;
  const now = STATUSES.indexOf(status);
  return (
    <>
      <div className="progress" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={now + 1} aria-label="Order progress">
        <i style={{ width: `${(now / 4) * 100}%` }} />
      </div>
      <ol className="timeline">
        {STEPS.map((step, i) => <li key={step} className={i < now || status === "DELIVERED" ? "done" : i === now ? "now" : ""}><span>{i + 1}</span>{step}</li>)}
      </ol>
    </>
  );
}
