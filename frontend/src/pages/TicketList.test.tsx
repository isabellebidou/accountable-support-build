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

const ticket = (number: number, subject: string) => ({
  number, subject, priority: "High", status: "Open", created_at: "2026-06-01T09:00:00+00:00",
  first_answered_at: null, solved_at: null, contact_id: 5, customer: "Sam Carter",
  organization_id: 1, organization: "Harbor & Pine", assignee_id: null, assignee: null,
  rating: null as number | null, rating_comment: null as string | null,
  sla: {
    first_reply: { due_at: "x", state: "breached", seconds_left: null, seconds_over: 5400 },
    solve: { due_at: "x", state: "due_soon", seconds_left: 1800, seconds_over: null },
    breached: true, due_soon: false,
  },
});

function mockApi() {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      if (url === "/api/meta") return ok(meta);
      if (init?.method === "POST") return ok(ticket(1151, "Broken printer"));
      return ok({ tickets: [ticket(1002, "Booking page slow"), ticket(1001, "Wi-Fi drops")], total: 2 });
    }),
  );
  return calls;
}

const renderApp = () =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => vi.unstubAllGlobals());

describe("ticket list", () => {
  it("lands on the list and shows the tickets", async () => {
    mockApi();
    renderApp();
    expect(await screen.findByText("Booking page slow")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tickets" })).toBeInTheDocument();
    expect(screen.getByText("2 tickets")).toBeInTheDocument();
    expect(screen.getByText("#1002")).toBeInTheDocument();
    expect(screen.getAllByText("Nobody yet").length).toBeGreaterThan(0);
  });

  it("asks the backend when a filter changes", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.selectOptions(screen.getByLabelText("Priority"), "Urgent");
    await waitFor(() => expect(calls.some((c) => c.includes("priority=Urgent"))).toBe(true));
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  });

  it("searches after typing", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.type(screen.getByLabelText("Search subjects and customers"), "wifi");
    await waitFor(() => expect(calls.some((c) => c.includes("q=wifi"))).toBe(true));
  });

  it("sorts when a column heading is clicked, and flips the direction", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await waitFor(() => expect(calls.some((c) => c.includes("sort=subject&dir=asc"))).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await waitFor(() => expect(calls.some((c) => c.includes("sort=subject&dir=desc"))).toBe(true));
  });

  it("shows the time left and flags breaches", async () => {
    mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    expect(screen.getAllByText(/Breached 1 h 30 min ago/).length).toBe(2);
    expect(screen.getAllByText(/30 min left/).length).toBe(2);
  });

  it("filters to breached tickets", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.selectOptions(screen.getByLabelText("SLA"), "breached");
    await waitFor(() => expect(calls.some((c) => c.includes("sla=breached"))).toBe(true));
  });

  it("adds a ticket from the form", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.click(screen.getByRole("button", { name: "New ticket" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    const form = within(dialog);
    await userEvent.selectOptions(form.getByLabelText("Customer organization"), "1");
    await userEvent.selectOptions(form.getByLabelText("Customer"), "5");
    await userEvent.type(form.getByLabelText("Subject"), "Broken printer");
    await userEvent.type(form.getByLabelText("What the customer said"), "It will not print.");
    await userEvent.click(form.getByRole("button", { name: "Add ticket" }));
    expect(await screen.findByText("Ticket #1151 was added.")).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith("POST /api/tickets"))).toBe(true);
  });

  it("asks for the missing details before saving", async () => {
    const calls = mockApi();
    renderApp();
    await screen.findByText("Booking page slow");
    await userEvent.click(screen.getByRole("button", { name: "New ticket" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await userEvent.click(within(dialog).getByRole("button", { name: "Add ticket" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Choose a customer");
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });
});
