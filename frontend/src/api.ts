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
