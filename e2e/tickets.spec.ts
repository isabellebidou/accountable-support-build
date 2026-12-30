import { expect, test } from "@playwright/test";

test("lands on the ticket list with sample data", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/tickets$/);
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
  await expect(page.getByText(/^1[5-9]\d tickets$|^150 tickets$/)).toBeVisible();
});

test("searches and filters the list", async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  const all = await page.locator("tbody tr").count();

  await page.getByLabel("Priority").selectOption("Urgent");
  await expect(async () => {
    const n = await page.locator("tbody tr").count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(all);
  }).toPass();
  for (const pill of await page.locator("tbody .priority-urgent").all()) await expect(pill).toBeVisible();

  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByLabel("Search subjects and customers").fill("priya nair");
  await expect(async () => {
    const rows = page.locator("tbody tr");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) await expect(row).toContainText("Priya Nair");
  }).toPass();
});

test("sorts by a column", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("button", { name: /Subject/ }).click();
  await expect(page.getByRole("columnheader", { name: /Subject/ })).toHaveAttribute("aria-sort", "ascending");
  await expect(async () => {
    const subjects = await page.locator("tbody td.subject").allTextContents();
    expect(subjects.length).toBeGreaterThan(100);
    const sorted = [...subjects].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    expect(subjects.map((s) => s.toLowerCase())).toEqual(sorted.map((s) => s.toLowerCase()));
  }).toPass();
});

test("adds a ticket, and it is still there after a refresh", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("button", { name: "New ticket" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer organization").selectOption({ label: "Harbor & Pine" });
  await dialog.getByLabel("Customer", { exact: true }).selectOption({ label: "Sam Carter" });
  await dialog.getByLabel("Subject").fill("Card reader will not connect");
  await dialog.getByLabel("What the customer said").fill("The reader at the bar will not pair.");
  await dialog.getByLabel("Priority").selectOption("High");
  await dialog.getByRole("button", { name: "Add ticket" }).click();

  await expect(page.getByRole("status")).toContainText("was added");
  await page.reload();
  await page.getByLabel("Search subjects and customers").fill("card reader will not");
  const row = page.locator("tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Sam Carter");
  await expect(row).toContainText("New");
  await expect(row).toContainText("High");
});

test("shows time left and filters to breached tickets", async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await expect(page.locator("tbody .sla-due-soon").first()).toBeVisible();
  const all = await page.locator("tbody tr").count();

  await page.getByLabel("SLA").selectOption("breached");
  await expect(async () => {
    const n = await page.locator("tbody tr").count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(all);
  }).toPass();
  for (const row of await page.locator("tbody tr").all()) {
    await expect(row.locator(".sla-breached, .sla-missed").first()).toBeVisible();
  }
});


test("the dashboard shows charts that match the tickets", async ({ page, request }) => {
  const { total } = await (await request.get("/api/tickets")).json();
  await page.goto("/");
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator(".stat-value").first()).toHaveText(String(total));
  await expect(page.getByRole("region", { name: "Ticket volume by week" }).locator("svg.recharts-surface")).toBeVisible();
  await expect(page.getByRole("region", { name: "Median time by priority" }).locator(".recharts-bar-rectangle").first()).toBeVisible();
});


test("opens a ticket from the list, replies, and the change is still there after a refresh", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("button", { name: "New ticket" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer organization").selectOption({ label: "Lantern Hotels" });
  await dialog.getByLabel("Customer", { exact: true }).selectOption({ label: "Elena Petrova" });
  await dialog.getByLabel("Subject").fill("Door lock panel offline");
  await dialog.getByLabel("What the customer said").fill("The panel on floor 3 shows nothing.");
  await dialog.getByRole("button", { name: "Add ticket" }).click();
  await page.getByLabel("Search subjects and customers").fill("door lock panel");
  await page.locator("tbody tr").getByText("Door lock panel offline").click();

  await expect(page).toHaveURL(/\/tickets\/\d+$/);
  await expect(page.getByRole("heading", { name: "Door lock panel offline" })).toBeVisible();
  await expect(page.getByText("The panel on floor 3 shows nothing.")).toBeVisible();

  await page.getByLabel("Assignee").selectOption({ index: 1 });
  await page.getByRole("tab", { name: "Internal note" }).click();
  await page.getByRole("textbox", { name: "Internal note" }).fill("Check the gateway first");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("First answered").locator("xpath=following-sibling::dd[1]")).toHaveText("Not yet");

  await page.getByRole("tab", { name: "Reply" }).click();
  await page.getByRole("textbox", { name: "Reply" }).fill("We are on it.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await page.getByLabel("Status").selectOption("Solved");

  await page.reload();
  await expect(page.getByText("We are on it.")).toBeVisible();
  await expect(page.getByText("Check the gateway first")).toBeVisible();
  await expect(page.getByLabel("Status")).toHaveValue("Solved");
  await expect(page.getByText("First answered").locator("xpath=following-sibling::dd[1]")).not.toHaveText("Not yet");
  await expect(page.getByText(/changed Status from/)).toBeVisible();
});

test("a customer rates a solved ticket and the rating shows in the list", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByLabel("Status").selectOption("Solved");
  const link = page.getByRole("link", { name: /Satisfaction page/ }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  const number = href!.split("/").pop()!;

  await page.goto(href!);
  await expect(page.getByRole("heading", { name: "How did we do?" })).toBeVisible();
  await page.getByLabel(/^5/).check({ force: true });
  await page.getByLabel(/Comment/).fill("Sorted in minutes");
  await page.getByRole("button", { name: "Send rating" }).click();
  await expect(page.getByRole("status")).toContainText("5 out of 5");

  await page.reload();
  await expect(page.getByRole("status")).toContainText("5 out of 5");

  await page.goto("/tickets");
  await page.getByLabel("Search subjects and customers").fill(number);
  const row = page.locator("tbody tr", { hasText: `#${number}` });
  await expect(row).toContainText("Sorted in minutes");
});

test("a solved ticket shows its satisfaction link, and the rating after the customer sends it", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByLabel("Status").selectOption("Solved");
  await page.locator("tbody tr").first().locator("a.ticket-link").first().click();
  await expect(page.getByText("Customer rating")).toBeVisible();
  const link = page.getByRole("link", { name: /\/satisfaction\/\d+$/ });
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  await page.goto(href!);
  const unrated = await page.getByRole("button", { name: "Send rating" }).count();
  if (unrated) {
    await page.getByLabel(/^3/).check({ force: true });
    await page.getByRole("button", { name: "Send rating" }).click();
  }
  await expect(page.getByRole("status")).toContainText("out of 5");
  await page.goto(`/tickets/${href!.split("/").pop()}`);
  await expect(page.getByText(/\d out of 5/)).toBeVisible();
});
