import { expect, test } from "@playwright/test";
import { addDays, todayIn, weekdayOf, WEEKDAYS } from "../../src/lib/dates";

// Follows foundation.spec.ts, which leaves a host account with one long term
// that requires 80% and allows 7 absences.
test.use({ timezoneId: "UTC" });

test("a student adds a timetable, marks classes and sees their skips", async ({ page }) => {
  const today = todayIn("UTC");
  const day = WEEKDAYS[weekdayOf(today) - 1]!;
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });
  const nav = page.getByRole("navigation", { name: "Main" });

  await test.step("a class and its course are added together", async () => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("hana@example.com");
    await page.getByLabel("Password").fill("a-long-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("link", { name: "Add a class" }).click();
    await page.getByLabel("Day", { exact: true }).selectOption(day);
    await page.getByLabel("Starts").fill("00:00");
    await page.getByLabel("Ends").fill("23:59");
    await page.getByLabel("Applies from").fill(addDays(today, -35));
    await page.getByRole("button", { name: "Add class" }).click();
    await expect(page.getByText("Enter a course name.")).toBeVisible();
    await page.getByLabel("New course name").fill("World History");
    await page.getByLabel("Room (optional)").fill("Hall 2");
    await page.getByRole("button", { name: "Add class" }).click();
    await expect(page.getByRole("heading", { name: day })).toBeVisible();

    await page.getByRole("link", { name: "Add a class" }).click();
    await page.getByLabel("Course", { exact: true }).selectOption("A new course");
    await page.getByLabel("New course name").fill("Chemistry Lab");
    await page.getByLabel("Day", { exact: true }).selectOption(day);
    await page.getByLabel("Starts").fill("00:10");
    await page.getByLabel("Ends").fill("23:59");
    await page.getByLabel("Applies from").fill(today);
    await page.getByRole("button", { name: "Add class" }).click();
    await expect(page.getByRole("link", { name: /Chemistry Lab/ })).toBeVisible();
    await shot("timetable");
  });

  const card = page.getByRole("listitem").filter({ hasText: "World History" });
  await test.step("earlier classes are marked in one go, then undone and redone", async () => {
    await nav.getByRole("link", { name: "Today" }).click();
    await page.getByRole("link", { name: "5 earlier classes aren't marked" }).click();
    await page.getByLabel("To", { exact: true }).fill(addDays(today, -1));
    await page.getByRole("button", { name: "Mark classes" }).click();
    await expect(page.getByText("Marked 5 classes present.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("heading", { name: "Not marked yet" })).toContainText("(");
    await page.getByLabel("To", { exact: true }).fill(addDays(today, -1));
    await page.getByRole("button", { name: "Mark classes" }).click();
    await expect(page.getByText("Marked 5 classes present.")).toBeVisible();
    await shot("mark");
  });

  await test.step("one tap marks today's class, and a second tap clears it", async () => {
    await nav.getByRole("link", { name: "Today" }).click();
    await expect(card.getByText("Now", { exact: true })).toBeVisible();
    const present = card.getByRole("button", { name: "Present" });
    const absent = card.getByRole("button", { name: "Absent" });
    await present.click();
    await expect(present).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Marked World History present.")).toBeVisible();
    // 6 of 6 at 80%: one more can be missed (6 of 7), but not two (6 of 8).
    await expect(card).toContainText("100%");
    await expect(card).toContainText("1 safe to miss now");
    await absent.click();
    await expect(card).toContainText("83.3%");
    await expect(card).toContainText("Don't miss the next one");
    await absent.click();
    await expect(absent).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Cleared the mark for World History.")).toBeVisible();
    await present.click();
    await expect(page.getByText("Marked World History present.")).toBeVisible();
    await page.reload();
    await expect(present).toHaveAttribute("aria-pressed", "true");
    await shot("today");
  });

  await test.step("a cancelled class stops counting, and a moved one changes day", async () => {
    const lab = page.getByRole("listitem").filter({ hasText: "Chemistry Lab" });
    await lab.getByRole("link", { name: "Change" }).click();
    await page.getByRole("button", { name: "Mark as cancelled" }).click();
    await expect(page.getByRole("heading", { name: "This class is cancelled" })).toBeVisible();
    await page.getByRole("button", { name: "It's on after all" }).click();
    await page.getByLabel("New date").fill(addDays(today, 1));
    await page.getByRole("button", { name: "Move class" }).click();
    await expect(page).toHaveURL(new RegExp(`/day/${addDays(today, 1)}$`));
    await expect(page.getByText("Moved from")).toBeVisible();
    await shot("day");
  });

  await test.step("a course keeps its own rule, and can be hidden and restored", async () => {
    await nav.getByRole("link", { name: "Courses" }).click();
    await page.getByRole("link", { name: /World History/ }).click();
    await page.getByLabel("Minimum attendance (%)").fill("100");
    await page.getByLabel("Maximum absences").selectOption("own");
    await page.getByRole("button", { name: "Save course" }).click();
    await expect(page.getByText("Enter this course's limit.")).toBeVisible();
    await page.getByLabel("Its own limit").fill("2");
    await page.getByRole("button", { name: "Save course" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await expect(page.getByText("0 of 2")).toBeVisible();
    await expect(page.getByText("At risk")).toBeVisible();
    await shot("course");
    await page.getByRole("button", { name: "Hide course" }).click();
    await expect(page.getByRole("heading", { name: "Restore this course" })).toBeVisible();
    await nav.getByRole("link", { name: "Courses" }).click();
    await page.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByRole("link", { name: /World History/ })).toBeVisible();
    await shot("courses");
  });

  await test.step("a holiday takes a class off Today", async () => {
    await nav.getByRole("link", { name: "Timetable" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Festival");
    await page.getByLabel("First day").fill(today);
    await page.getByLabel("Last day").fill(today);
    await page.getByRole("button", { name: "Add dates" }).click();
    await expect(page.getByText("Added Festival.")).toBeVisible();
    await nav.getByRole("link", { name: "Today" }).click();
    await expect(card).toContainText("Festival. This class doesn't count.");
  });

  expect(problems).toEqual([]);
});
