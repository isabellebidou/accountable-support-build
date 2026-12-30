import { SlaTarget } from "../api";
import { formatDuration } from "../format";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

export function PriorityPill({ priority }: { priority: string }) {
  return <span className={`pill priority-${slug(priority)}`}>{priority}</span>;
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill status-${slug(status)}`}>{status}</span>;
}

/** One SLA target: the time left, or how it ended. */
export function SlaBadge({ label, target }: { label: string; target: SlaTarget }) {
  let text: string;
  switch (target.state) {
    case "met":
      text = "Met";
      break;
    case "missed":
      text = `Missed by ${formatDuration(target.seconds_over ?? 0)}`;
      break;
    case "breached":
      text = `Breached ${formatDuration(target.seconds_over ?? 0)} ago`;
      break;
    default:
      text = `${formatDuration(target.seconds_left ?? 0)} left`;
  }
  return (
    <span className={`sla sla-${target.state.replace("_", "-")}`}>
      <span className="sla-label">{label}</span> {text}
    </span>
  );
}
