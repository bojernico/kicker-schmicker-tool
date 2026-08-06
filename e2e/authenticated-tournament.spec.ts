import { expect, test } from "@playwright/test";

test("runs the protected tournament workflow from login to archive", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/turnier");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Benutzername").fill("e2e-user");
  await page.getByLabel("Passwort").fill("wrong-password");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByText("Benutzername oder Passwort ist falsch.", { exact: true })).toBeVisible();

  await page.getByLabel("Benutzername").fill("e2e-user");
  await page.getByLabel("Passwort").fill("e2e-password");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/turnier$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kein aktives Turnier");

  await page.getByRole("link", { name: "Spielerpool" }).click();
  for (const name of ["Anna E2E", "Berta E2E", "Carla E2E", "Dora E2E"]) {
    const control = page.locator("details").filter({ hasText: "Spieler anlegen" });
    if (!(await control.evaluate((element) => (element as HTMLDetailsElement).open))) {
      await control.locator("summary").click();
    }
    await page.getByLabel("Name").fill(name);
    await page.getByRole("button", { name: "Spieler speichern" }).click();
    await expect(control.getByText(`Spieler „${name}“ wurde angelegt.`)).toBeVisible();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }

  await page.getByRole("link", { name: "Turnier", exact: true }).click();
  await page.getByLabel("Turniername").fill("E2E Quartalsturnier");
  await page.getByRole("button", { name: "Turnier anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Quartalsturnier");

  const managementSummary = page.locator("summary").filter({ hasText: "Turnier verwalten" });
  const management = managementSummary.locator("..");
  if (!(await management.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await managementSummary.click();
  }
  for (const name of ["Anna E2E", "Berta E2E", "Carla E2E", "Dora E2E"]) {
    await page.getByLabel(name, { exact: true }).check();
  }
  await page.getByRole("button", { name: "Auswahl hinzufügen" }).click();
  await expect(page.getByText("4 Spieler wurden hinzugefügt.")).toBeVisible();

  await page.getByRole("button", { name: "Nächstes Spiel erzeugen" }).click();
  await expect(page.getByText("Spiel #1 wurde erzeugt.")).toBeVisible();
  await page.getByRole("group", { name: "Team Limette" }).getByRole("button", { name: "5", exact: true }).click();
  await page.getByRole("group", { name: "Team Anthrazit" }).getByRole("button", { name: "3", exact: true }).click();
  await page.getByRole("button", { name: "Spiel abschließen" }).click();
  await expect(page.getByText("Spiel #1 wurde abgeschlossen.")).toBeVisible();

  if (!(await management.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await managementSummary.click();
  }
  await management.getByText("Turnier abschließen", { exact: true }).click();
  await page.getByRole("button", { name: "Abschluss bestätigen" }).click();
  await expect(page).toHaveURL(/\/archiv$/);
  await expect(page.getByRole("heading", { name: "E2E Quartalsturnier" })).toBeVisible();
  await expect(page.getByText("1", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/archiv");
  await expect(page).toHaveURL(/\/login$/);
});
