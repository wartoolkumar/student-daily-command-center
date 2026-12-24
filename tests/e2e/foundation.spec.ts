import { expect, test, type Page } from "@playwright/test";

async function fillAccount(page: Page, name: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(`${name.toLowerCase()}@example.com`);
  await page.getByLabel("Password").fill("a-long-password");
}

async function signIn(page: Page, name: string, password: string) {
  await page.getByLabel("Email").fill(`${name.toLowerCase()}@example.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a new install, from host setup to a student's password reset", async ({ page, browser }) => {
  const shot = (name: string, p = page) =>
    p.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

  await test.step("the first visitor needs the setup code", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/setup$/);
    await fillAccount(page, "Hana");
    await page.getByLabel("Setup code").fill("wrong");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("doesn't match SETUP_CODE")).toBeVisible();
    await expect(page.getByLabel("Name")).toHaveValue("Hana");
    await shot("setup");
    await page.getByLabel("Setup code").fill("open-sesame");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
  });

  await test.step("onboarding needs a threshold, then shows the term on Today", async () => {
    const year = new Date().getFullYear();
    await page.getByLabel("What does your college call a term?").fill("Trimester");
    await page.getByLabel("How many in a year?").fill("3");
    await page.getByLabel("Name of this term").fill("Trimester 1");
    await page.getByLabel("First day").fill(`${year - 1}-01-01`);
    await page.getByLabel("Last day (optional)").fill(`${year + 1}-12-31`);
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page.getByText("Enter your college's minimum attendance.")).toBeVisible();
    await expect(page.getByLabel("Name of this term")).toHaveValue("Trimester 1");
    await page.getByLabel("Minimum attendance (%)").fill("80");
    await page.getByLabel("Maximum absences (optional)").fill("7");
    await shot("onboarding");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page.getByRole("heading", { name: "Add your timetable" })).toBeVisible();
  });

  await test.step("rules can be edited, and a term archived and restored", async () => {
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("link", { name: "Terms" }).click();
    await page.getByRole("link", { name: /Trimester 1/ }).click();
    await page.getByLabel("Medical leave cap (optional)").fill("4");
    await page.getByLabel("On-duty leave", { exact: true }).selectOption("excluded");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByRole("link", { name: /Trimester 1/ }).click();
    await expect(page.getByLabel("Medical leave cap (optional)")).toHaveValue("4");
    await expect(page.getByLabel("On-duty leave", { exact: true })).toHaveValue("excluded");
    await page.getByRole("button", { name: "Archive term" }).click();
    await expect(page.getByRole("heading", { name: "Archived" })).toBeVisible();
    await page.getByRole("link", { name: /Trimester 1/ }).click();
    await page.getByRole("button", { name: "Restore term" }).click();
    await expect(page.getByRole("heading", { name: "Archived" })).toBeHidden();
    await shot("terms");
  });

  let invite = "";
  await test.step("the host makes an invite", async () => {
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("link", { name: "Host" }).click();
    await page.getByLabel("Who is it for?").fill("Friends");
    await page.getByRole("button", { name: "Create invite link" }).click();
    invite = await page.getByLabel("One-time link").inputValue();
    expect(invite).toContain("/sign-up?invite=");
    await expect(page.getByText("0 of 1 used")).toBeVisible();
  });

  const context = await browser.newContext();
  const other = await context.newPage();
  await test.step("a student joins with it, and sees no host tools", async () => {
    await other.goto("/sign-up");
    await expect(other.getByRole("heading", { name: "You need an invite" })).toBeVisible();
    await other.goto(invite);
    await shot("sign-up", other);
    await fillAccount(other, "Sam");
    await other.getByRole("button", { name: "Create account" }).click();
    await expect(other).toHaveURL(/\/onboarding$/);
    await other.goto("/host");
    await expect(other).not.toHaveURL(/\/host$/);
    await other.goto(invite.replace(/invite=.*/, "invite=made-up"));
    await expect(other).toHaveURL(/\/onboarding$/);
  });

  await test.step("the host sends a reset link, which works once", async () => {
    await page.reload();
    await page.getByText("Manage Sam").click();
    await page.getByRole("button", { name: "Create password reset link" }).click();
    const link = await page.getByLabel("One-time link").inputValue();
    await shot("host");
    await other.goto(link);
    await other.getByLabel("New password").fill("a-different-password");
    await other.getByRole("button", { name: "Change password" }).click();
    await expect(other.getByText("Your password is changed.")).toBeVisible();
    await signIn(other, "Sam", "a-long-password");
    await expect(other.getByText("don't match")).toBeVisible();
    await signIn(other, "Sam", "a-different-password");
    await expect(other).toHaveURL(/\/onboarding$/);
    await other.goto(link);
    await expect(other.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  });

  await test.step("a student can download and delete their data", async () => {
    const data = await (await context.request.get("/export")).json();
    expect(data.account.email).toBe("sam@example.com");
    await other.goto("/settings");
    await shot("settings", other);
    await other.getByText("Delete my account").first().click();
    await other.getByLabel("Confirm your password").fill("a-different-password");
    await other.getByRole("button", { name: "Delete my account" }).click();
    await expect(other).toHaveURL(/\/sign-in$/);
    await shot("sign-in", other);
  });

  await test.step("private pages need a session", async () => {
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    for (const path of ["/", "/terms", "/terms/new", "/timetable", "/courses", "/mark", "/settings", "/host", "/export"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in$/);
    }
  });
});
