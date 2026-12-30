import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, vi } from "vitest";
import App from "../App";

const meta = {
  statuses: ["New", "Open", "Waiting on customer", "Solved"],
  priorities: ["Low", "Normal", "High", "Urgent"],
  organizations: [{ id: 1, name: "Harbor & Pine", industry: "Hospitality" }],
  contacts: [{ id: 5, name: "Sam Carter", organization_id: 1, organization: "Harbor & Pine" }],
  team: [{ id: 1, name: "Dev Menon" }],
};

function makeTicket(assignee: boolean) {
  return {
    number: 1002, subject: "Booking page slow", priority: "High", status: "Open",
    created_at: "2026-06-01T09:00:00+00:00", first_answered_at: null, solved_at: null,
    contact_id: 5, customer: "Sam Carter", organization_id: 1, organization: "Harbor & Pine",
    assignee_id: assignee ? 1 : null, assignee: assignee ? "Dev Menon" : null,
    sla: {
      first_reply: { due_at: "x", state: "breached", seconds_left: null, seconds_over: 5400 },
      solve: { due_at: "x", state: "on_track", seconds_left: 7200, seconds_over: null },
      breached: true, due_soon: false,
    },
    customer_email: "sam@harborpine.example", customer_job_title: "Owner",
    events: [
      { id: 1, ticket_id: 1002, kind: "customer", author: "Sam Carter", body: "The page takes ages.", field: null, old_value: null, new_value: null, created_at: "2026-06-01T09:00:00+00:00" },
      { id: 2, ticket_id: 1002, kind: "note", author: "Dev Menon", body: "Looks like the database.", field: null, old_value: null, new_value: null, created_at: "2026-06-01T09:30:00+00:00" },
      { id: 3, ticket_id: 1002, kind: "change", author: "Dev Menon", body: "", field: "status", old_value: "New", new_value: "Open", created_at: "2026-06-01T09:31:00+00:00" },
    ],
  };
}

function mockApi(assignee = true) {
  const calls: { method: string; url: string; body?: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: init?.body as string | undefined });
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      if (url === "/api/meta") return ok(meta);
      if (url === "/api/tickets/1002" && !init?.method) return ok(makeTicket(assignee));
      if (url === "/api/tickets/1002/events") {
        const t = makeTicket(assignee);
        const sent = JSON.parse(init!.body as string);
        t.events.push({ id: 9, ticket_id: 1002, kind: sent.kind, author: "Dev Menon", body: sent.body, field: null, old_value: null, new_value: null, created_at: "2026-06-01T10:00:00+00:00" });
        return ok(t);
      }
      if (url === "/api/tickets/1002" && init?.method === "PATCH") return ok({ ...makeTicket(assignee), status: "Solved" });
      if (url === "/api/tickets/1002/articles" && init?.method === "POST")
        return ok({ articles: [{ id: 2, title: "Backups", category: "Backups", excerpt: "", updated_at: "2026-06-01T09:00:00+00:00" }] });
      if (url === "/api/tickets/1002/articles") return ok({ articles: [] });
      if (url.startsWith("/api/articles?"))
        return ok({ articles: [{ id: 2, title: "Backups", category: "Backups", excerpt: "", updated_at: "2026-06-01T09:00:00+00:00" }], categories: [], total: 1 });
      return { ok: false, status: 404, json: async () => ({ detail: "Ticket not found" }) };
    }),
  );
  return calls;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => vi.unstubAllGlobals());

test("shows the conversation oldest first, with notes and changes", async () => {
  mockApi();
  renderAt("/tickets/1002");
  expect(await screen.findByRole("heading", { name: "Booking page slow" })).toBeInTheDocument();
  const items = within(screen.getByRole("region", { name: "Conversation" })).getAllByRole("listitem");
  expect(items).toHaveLength(3);
  expect(items[0]).toHaveTextContent("The page takes ages.");
  expect(items[1]).toHaveAttribute("data-kind", "note");
  expect(items[2]).toHaveTextContent("changed Status from New to Open");
});

test("shows the response targets and the breached flag", async () => {
  mockApi();
  renderAt("/tickets/1002");
  expect(await screen.findByText("Breached")).toBeInTheDocument();
  const targets = screen.getByLabelText("Response targets");
  expect(within(targets).getByText(/Breached 1 h 30 min ago/)).toBeInTheDocument();
  expect(within(targets).getByText(/2 h left/)).toBeInTheDocument();
});

test("sends a reply and shows it", async () => {
  const calls = mockApi();
  renderAt("/tickets/1002");
  await screen.findByRole("heading", { name: "Booking page slow" });
  await userEvent.type(screen.getByRole("textbox", { name: "Reply" }), "We are looking into it");
  await userEvent.click(screen.getByRole("button", { name: "Send reply" }));
  await waitFor(() => expect(screen.getByText("We are looking into it")).toBeInTheDocument());
  const post = calls.find((c) => c.method === "POST")!;
  expect(JSON.parse(post.body!)).toEqual({ kind: "reply", body: "We are looking into it" });
});

test("a reply cannot be sent while nobody is assigned, but a customer answer can", async () => {
  mockApi(false);
  renderAt("/tickets/1002");
  await screen.findByRole("heading", { name: "Booking page slow" });
  expect(screen.getByRole("button", { name: "Send reply" })).toBeDisabled();
  await userEvent.click(screen.getByRole("tab", { name: "Customer's answer" }));
  expect(screen.getByRole("button", { name: "Record answer" })).toBeEnabled();
});

test("changes the status", async () => {
  const calls = mockApi();
  renderAt("/tickets/1002");
  await screen.findByRole("heading", { name: "Booking page slow" });
  await userEvent.selectOptions(screen.getByLabelText("Status"), "Solved");
  await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
  expect(JSON.parse(calls.find((c) => c.method === "PATCH")!.body!)).toEqual({ status: "Solved" });
});

test("says when the ticket does not exist", async () => {
  mockApi();
  renderAt("/tickets/77");
  expect(await screen.findByRole("alert")).toHaveTextContent("That ticket does not exist.");
});

test("shows the satisfaction link and the rating on a solved ticket", async () => {
  mockApi();
  renderAt("/tickets/1002");
  await screen.findByText("Booking page slow");
  expect(screen.queryByText("Customer rating")).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Status"), "Solved");
  expect(await screen.findByText("Not rated yet")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /\/satisfaction\/1002$/ })).toHaveAttribute("href", "/satisfaction/1002");
});

test("searches the knowledge base and links an article to the ticket", async () => {
  const calls = mockApi();
  renderAt("/tickets/1002");
  await screen.findByRole("heading", { name: "Booking page slow" });
  expect(await screen.findByText("No articles linked yet.")).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Search articles to link"), "backup");
  await userEvent.click(await screen.findByRole("button", { name: "Link Backups" }));
  expect(await screen.findByRole("link", { name: "Backups" })).toBeInTheDocument();
  expect(calls.some((c) => c.method === "POST" && c.url === "/api/tickets/1002/articles")).toBe(true);
});
