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
