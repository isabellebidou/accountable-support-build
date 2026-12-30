import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, vi } from "vitest";
import App from "../App";

const dashboard = {
  totals: { tickets: 150, open: 90, solved: 60, breached: 33 },
  volume_by_week: [{ week: "2026-06-08", tickets: 12 }, { week: "2026-06-15", tickets: 9 }],
  response_times: [
    { priority: "Low", median_first_reply_hours: 5, median_solve_hours: 90, first_reply_target_hours: 24, solve_target_hours: 168 },
  ],
  breaches: [{ priority: "Low", first_reply: 1, solve: 2, tickets: 3 }],
  satisfaction: [{ week: "2026-06-08", average: 4.2, ratings: 5 }],
};

afterEach(() => vi.unstubAllGlobals());

test("shows the totals, the charts and the ratings placeholder", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => dashboard })));
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  expect(screen.getByText("150")).toBeInTheDocument();
  expect(screen.getByText("33")).toBeInTheDocument();
  for (const name of ["Ticket volume by week", "Median time by priority", "SLA breaches by priority"]) {
    expect(screen.getByRole("region", { name })).toBeInTheDocument();
  }
  expect(screen.getByRole("region", { name: "Satisfaction score over time" })).toBeInTheDocument();
  expect(screen.queryByText("No ratings yet.")).not.toBeInTheDocument();
});
