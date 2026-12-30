const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

export function PriorityPill({ priority }: { priority: string }) {
  return <span className={`pill priority-${slug(priority)}`}>{priority}</span>;
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill status-${slug(status)}`}>{status}</span>;
}
