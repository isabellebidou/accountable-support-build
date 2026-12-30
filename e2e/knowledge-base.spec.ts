import { expect, test } from "@playwright/test";

test("browses and searches the knowledge base", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Knowledge base" }).click();
  await expect(page.getByRole("heading", { name: "Knowledge base", level: 1 })).toBeVisible();
  await expect(page.getByText("15 articles")).toBeVisible();

  await page.getByLabel("Search articles").fill("wi-fi");
  await expect(page.getByText(/^[1-9] articles?$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Office Wi-Fi drops during the day" })).toBeVisible();
});

test("writes an article, edits it, and it is still there after a refresh", async ({ page }) => {
  await page.goto("/knowledge-base");
  await page.getByRole("button", { name: "New article" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Resetting the card reader");
  await dialog.getByLabel("Category").fill("Everyday fixes");
  await dialog.getByLabel("Article text").fill("Hold the power button for ten seconds.\n\nWait for the green light.");
  await dialog.getByRole("button", { name: "Add article" }).click();

  await expect(page.getByRole("heading", { name: "Resetting the card reader" })).toBeVisible();
  await expect(page.getByText("No tickets are linked")).toBeVisible();

  await page.getByRole("button", { name: "Edit article" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Resetting the card reader at the till");
  await page.getByRole("dialog").getByRole("button", { name: "Save article" }).click();
  await expect(page.getByRole("status")).toContainText("Article saved");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Resetting the card reader at the till" })).toBeVisible();
});

test("an article shows the tickets linked to it", async ({ page }) => {
  await page.goto("/knowledge-base");
  await page.getByRole("link", { name: "Fixing a booking calendar that is out of sync" }).click();
  await expect(page.getByRole("heading", { name: "Linked tickets" })).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("links an article from a ticket, and the article then shows the ticket", async ({ page }) => {
  const title = "Replacing a till roll";
  await page.request.post("/api/articles", { data: { title, category: "Everyday fixes", body: "Open the lid and drop the roll in." } });

  await page.goto("/tickets");
  await page.getByLabel("Search subjects and customers").fill("card payments declined");
  const row = page.locator("tbody tr").first();
  await expect(row).toBeVisible();
  const number = (await row.locator("td.mono").first().textContent())!.replace("#", "");
  await row.getByRole("link").first().click();

  const panel = page.getByRole("region", { name: "Knowledge base articles" });
  await panel.getByLabel("Search articles to link").fill("till roll");
  await panel.getByRole("button", { name: `Link ${title}` }).click();
  await expect(panel.getByRole("list", { name: "Linked articles" })).toContainText(title);

  await page.reload();
  await page.getByRole("region", { name: "Knowledge base articles" }).getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: "Linked tickets" })).toBeVisible();
  await expect(page.locator("tbody tr", { hasText: `#${number}` })).toBeVisible();
});
