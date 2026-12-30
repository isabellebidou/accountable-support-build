export type SlaTarget = {
  due_at: string;
  state: "on_track" | "due_soon" | "breached" | "met" | "missed";
  seconds_left: number | null;
  seconds_over: number | null;
};

export type Sla = {
  first_reply: SlaTarget;
  solve: SlaTarget;
  breached: boolean;
  due_soon: boolean;
};

export type Ticket = {
  number: number;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
  first_answered_at: string | null;
  solved_at: string | null;
  contact_id: number;
  customer: string;
  organization_id: number;
  organization: string;
  assignee_id: number | null;
  assignee: string | null;
  rating: number | null;
  rating_comment: string | null;
  sla: Sla;
};

export type Meta = {
  statuses: string[];
  priorities: string[];
  organizations: { id: number; name: string; industry: string }[];
  contacts: { id: number; name: string; organization_id: number; organization: string }[];
  team: { id: number; name: string }[];
};

export type Filters = {
  q: string;
  status: string;
  priority: string;
  organization_id: string;
  assignee: string;
  sla: string;
};

export type Sort = { column: string; dir: "asc" | "desc" };

export type NewTicket = {
  subject: string;
  contact_id: number;
  priority: string;
  assignee_id: number | null;
  message: string;
};

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

export async function getMeta(): Promise<Meta> {
  return json(await fetch("/api/meta"));
}

export async function getTickets(filters: Filters, sort: Sort): Promise<Ticket[]> {
  const params = new URLSearchParams({ sort: sort.column, dir: sort.dir });
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const data = await json<{ tickets: Ticket[] }>(await fetch(`/api/tickets?${params}`));
  return data.tickets;
}

export async function createTicket(ticket: NewTicket): Promise<Ticket> {
  return json(
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ticket),
    }),
  );
}

export type Dashboard = {
  totals: { tickets: number; open: number; solved: number; breached: number };
  volume_by_week: { week: string; tickets: number }[];
  response_times: {
    priority: string;
    median_first_reply_hours: number | null;
    median_solve_hours: number | null;
    first_reply_target_hours: number;
    solve_target_hours: number;
  }[];
  breaches: { priority: string; first_reply: number; solve: number; tickets: number }[];
  /** Average rating per week, only for weeks that have ratings. */
  satisfaction: { week: string; average: number; ratings: number }[];
};

export async function getDashboard(): Promise<Dashboard> {
  return json(await fetch("/api/dashboard"));
}


export type TicketEvent = {
  id: number;
  ticket_id: number;
  kind: "customer" | "reply" | "note" | "change";
  author: string;
  body: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
};

export type TicketDetail = Ticket & {
  customer_email: string;
  customer_job_title: string;
  events: TicketEvent[];
};

export type TicketChanges = {
  status?: string;
  priority?: string;
  assignee_id?: number;
  unassign?: boolean;
};

async function failure(res: Response): Promise<never> {
  let message = `Request failed (${res.status})`;
  try {
    const data = await res.json();
    if (typeof data.detail === "string") message = data.detail;
  } catch {
    // keep the generic message
  }
  throw new Error(message);
}

export async function getTicket(number: number): Promise<TicketDetail> {
  const res = await fetch(`/api/tickets/${number}`);
  if (!res.ok) return failure(res);
  return res.json();
}

export async function addEvent(number: number, kind: "reply" | "note" | "customer", body: string): Promise<TicketDetail> {
  const res = await fetch(`/api/tickets/${number}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, body }),
  });
  if (!res.ok) return failure(res);
  return res.json();
}

export async function changeTicket(number: number, changes: TicketChanges): Promise<TicketDetail> {
  const res = await fetch(`/api/tickets/${number}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!res.ok) return failure(res);
  return res.json();
}

export type Satisfaction = {
  number: number;
  subject: string;
  status: string;
  customer: string;
  solved: boolean;
  rating: number | null;
  comment: string | null;
  rated_at: string | null;
};

export async function getSatisfaction(number: string): Promise<Satisfaction> {
  return json(await fetch(`/api/satisfaction/${encodeURIComponent(number)}`));
}

export async function sendRating(number: string, rating: number, comment: string): Promise<Satisfaction> {
  return json(
    await fetch(`/api/satisfaction/${encodeURIComponent(number)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating, comment }),
    }),
  );
}
