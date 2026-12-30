import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, vi } from "vitest";
import App from "../App";
import ArticlePicker from "../components/ArticlePicker";

const summary = (id: number, title: string, category = "Networks") => ({
  id, title, category, excerpt: `About ${title}`, updated_at: "2026-06-01T09:00:00+00:00", ticket_count: id === 1 ? 2 : 0,
});

const article = {
  id: 1, title: "Office Wi-Fi drops", category: "Networks", body: "First paragraph.\n\nSecond paragraph.",
  created_at: "2026-06-01T09:00:00+00:00", updated_at: "2026-06-01T09:00:00+00:00",
  tickets: [{ number: 1005, subject: "Wi-Fi drops", status: "Open", priority: "High", customer: "Sam Carter", organization: "Harbor & Pine" }],
};

function mockApi() {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      if (url.startsWith("/api/articles?"))
        return ok({ articles: [summary(1, "Office Wi-Fi drops"), summary(2, "Backups")], categories: ["Networks"], total: 2 });
      if (init?.method === "POST" && url === "/api/articles") return ok({ ...article, id: 3, title: "New one" });
      if (init?.method === "PUT") return ok({ ...article, title: "Renamed" });
      if (url === "/api/articles/1") return ok(article);
      if (url === "/api/tickets/1005/articles" && init?.method === "POST") return ok({ articles: [summary(2, "Backups")] });
      if (url === "/api/tickets/1005/articles") return ok({ articles: [] });
      return { ok: false, status: 404, json: async () => ({}) };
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

describe("knowledge base", () => {
  it("lists articles and searches", async () => {
    const calls = mockApi();
    renderAt("/knowledge-base");
    expect(await screen.findByText("Office Wi-Fi drops")).toBeInTheDocument();
    expect(screen.getByText("2 articles")).toBeInTheDocument();
    expect(screen.getByText("Linked to 2 tickets")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Search articles"), "wifi");
    await waitFor(() => expect(calls.some((c) => c.includes("q=wifi"))).toBe(true));
    await userEvent.selectOptions(screen.getByLabelText("Category"), "Networks");
    await waitFor(() => expect(calls.some((c) => c.includes("category=Networks"))).toBe(true));
  });

  it("writes a new article", async () => {
    const calls = mockApi();
    renderAt("/knowledge-base");
    await screen.findByText("Backups");
    await userEvent.click(screen.getByRole("button", { name: "New article" }));
    const dialog = within(await screen.findByRole("dialog", { hidden: true }));
    await userEvent.click(dialog.getByRole("button", { name: "Add article" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Fill in the title");
    await userEvent.type(dialog.getByLabelText("Title"), "New one");
    await userEvent.type(dialog.getByLabelText("Category"), "Networks");
    await userEvent.type(dialog.getByLabelText("Article text"), "Some text");
    await userEvent.click(dialog.getByRole("button", { name: "Add article" }));
    await waitFor(() => expect(calls).toContain("POST /api/articles"));
  });

  it("shows an article with its linked tickets, and edits it", async () => {
    const calls = mockApi();
    renderAt("/knowledge-base/1");
    expect(await screen.findByRole("heading", { name: "Office Wi-Fi drops" })).toBeInTheDocument();
    expect(screen.getByText("Second paragraph.")).toBeInTheDocument();
    expect(screen.getByText("#1005")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit article" }));
    const dialog = within(await screen.findByRole("dialog", { hidden: true }));
    await userEvent.clear(dialog.getByLabelText("Title"));
    await userEvent.type(dialog.getByLabelText("Title"), "Renamed");
    await userEvent.click(dialog.getByRole("button", { name: "Save article" }));
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeInTheDocument();
    expect(calls).toContain("PUT /api/articles/1");
  });

  it("lets a ticket search for an article and link it", async () => {
    const calls = mockApi();
    render(
      <MemoryRouter>
        <ArticlePicker ticketNumber={1005} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("No articles linked yet.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Search articles to link"), "backup");
    await userEvent.click(await screen.findByRole("button", { name: /Link Backups/ }));
    expect(await screen.findByRole("link", { name: "Backups" })).toBeInTheDocument();
    expect(calls).toContain("POST /api/tickets/1005/articles");
  });
});
