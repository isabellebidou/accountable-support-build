import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, vi } from "vitest";
import App from "../App";
import { Ticket } from "../api";
import RatingCell from "../components/RatingCell";

const base = {
  number: 1010, subject: "Wi-Fi drops", status: "Solved", customer: "Sam Carter", solved: true,
  rating: null as number | null, comment: null as string | null, rated_at: null as string | null,
};

function mockApi(initial: typeof base, status = 200) {
  const calls: { method: string; url: string; body?: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: init?.body as string | undefined });
      if (status !== 200) return { ok: false, status, json: async () => ({}) };
      if (init?.method === "POST") {
        const sent = JSON.parse(init.body as string);
        return { ok: true, status: 201, json: async () => ({ ...initial, rating: sent.rating, comment: sent.comment }) };
      }
      return { ok: true, status: 200, json: async () => initial };
    }),
  );
  return calls;
}

const open = () =>
  render(
    <MemoryRouter initialEntries={["/satisfaction/1010"]}>
      <App />
    </MemoryRouter>,
  );

afterEach(() => vi.unstubAllGlobals());

describe("satisfaction page", () => {
  it("takes a rating and a comment, then thanks the customer", async () => {
    const calls = mockApi(base);
    open();
    await screen.findByRole("heading", { name: "How did we do?" });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/^4/));
    await userEvent.type(screen.getByLabelText(/Comment/), "Quick fix");
    await userEvent.click(screen.getByRole("button", { name: "Send rating" }));
    expect(await screen.findByRole("heading", { name: "Thank you, Sam" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("4 out of 5");
    expect(screen.getByText("Quick fix")).toBeInTheDocument();
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.url).toBe("/api/satisfaction/1010");
    expect(JSON.parse(post.body!)).toEqual({ rating: 4, comment: "Quick fix" });
  });

  it("asks for a rating before sending", async () => {
    const calls = mockApi(base);
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Send rating" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a rating");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("shows an existing rating without the form", async () => {
    mockApi({ ...base, rating: 5, comment: "Great" });
    open();
    expect(await screen.findByRole("status")).toHaveTextContent("5 out of 5");
    expect(screen.queryByRole("button", { name: "Send rating" })).not.toBeInTheDocument();
  });

  it("says when the ticket is not solved yet", async () => {
    mockApi({ ...base, status: "Open", solved: false });
    open();
    expect(await screen.findByRole("heading", { name: /not solved yet/ })).toBeInTheDocument();
  });

  it("says when the ticket does not exist", async () => {
    mockApi(base, 404);
    open();
    expect(await screen.findByRole("heading", { name: /could not find/ })).toBeInTheDocument();
  });
});

describe("rating in the ticket list", () => {
  const ticket = {
    number: 1010, subject: "x", priority: "High", status: "Solved", created_at: "", first_answered_at: null,
    solved_at: null, contact_id: 1, customer: "", organization_id: 1, organization: "", assignee_id: null,
    assignee: null, rating: null as number | null, rating_comment: null as string | null,
    sla: {} as Ticket["sla"],
  };

  it("shows the rating and comment", () => {
    render(<RatingCell ticket={{ ...ticket, rating: 3, rating_comment: "Slow but fine" }} />);
    expect(screen.getByText("3 out of 5")).toBeInTheDocument();
    expect(screen.getByText("Slow but fine")).toBeInTheDocument();
  });

  it("links to the satisfaction page for a solved ticket without a rating", () => {
    render(<RatingCell ticket={ticket} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/satisfaction/1010");
  });

  it("shows nothing to rate on an open ticket", () => {
    render(<RatingCell ticket={{ ...ticket, status: "Open" }} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
