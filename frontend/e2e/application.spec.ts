import { test, expect } from "@playwright/test";
test("demo assessment, maintenance, simulation, all routes and responsive layout", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/login");
  await page.getByRole("button", { name: "Enter demo workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("CNC Mill 01", { exact: true })).toBeVisible();
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Machines", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Machines", exact: true }),
    ).toBeVisible();
  }
  await page.goto("/prediction");
  {
    const s = page.locator('select[name="machine_id"]');
    const value = await s.locator("option").nth(1).getAttribute("value");
    await s.selectOption(value!);
  }
  await page.getByRole("button", { name: "Run assessment" }).click();
  await expect(
    page.getByText("Dataset-domain failure probability", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View contributing factors" }).click();
  await expect(
    page.getByRole("heading", { name: "Explainable AI", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Base probability:", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.goto("/maintenance");
  await page.getByRole("button", { name: "Schedule maintenance" }).click();
  const dialog = page.getByRole("dialog");
  const value = await dialog
    .locator('select[name="machine_id"] option')
    .nth(1)
    .getAttribute("value");
  await dialog.locator('select[name="machine_id"]').selectOption(value!);
  await dialog.getByLabel("Task title").fill("Browser inspection");
  await dialog.getByLabel("Inspection date").fill("2027-01-05");
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(
    page.getByText("Browser inspection", { exact: true }),
  ).toBeVisible();
  await page.goto("/monitoring");
  const select = page.getByRole("combobox", { name: "Monitoring machine" });
  const mid = await select.locator("option").nth(1).getAttribute("value");
  await select.selectOption(mid!);
  await page.getByRole("button", { name: "Start simulation" }).click();
  await expect(
    page.getByText("simulation running", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/[^0] readings this session/)).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Stop simulation" }).click();
  for (const [route, title] of [
    ["dashboard", "Dashboard"],
    ["machines", "Machines"],
    ["anomalies", "Anomaly detection"],
    ["rul", "Remaining useful life"],
    ["models", "Model performance"],
    ["datasets", "Dataset management"],
    ["notifications", "Notifications"],
    ["reports", "Reports"],
    ["settings", "Settings"],
  ]) {
    await page.goto("/" + route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto("/reports");
  const reportDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF", exact: true }).first().click();
  expect((await reportDownload).suggestedFilename()).toBe(
    "maintenai-health.pdf",
  );
  await page.goto("/rul");
  await page
    .getByRole("button", { name: "Load official test engine 1 snapshot" })
    .click();
  await expect(page.getByLabel("Operating cycle")).toHaveValue(/\d+/);
  await expect(page.getByLabel("Settings and sensors JSON")).toHaveValue(
    /settings/,
  );
  await page.getByRole("button", { name: "Estimate remaining cycles" }).click();
  await expect(page.locator(".result-number")).toContainText("cycles");
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Machine fleet", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#main > div").first()).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: `../screenshots/dashboard-${testInfo.project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
