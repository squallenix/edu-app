import "dotenv/config";
import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcrypt";
import pg from "pg";

const { Pool } = pg;

const TS = Date.now();
const PASSWORD = "E2ePassword123!";
const ADMIN_EMAIL = `e2e-pw-admin-${TS}@test.local`;
const TEACHER_EMAIL = `e2e-pw-teacher-${TS}@test.local`;
const STUDENT_EMAIL = `e2e-pw-student-${TS}@test.local`;
const EXAM_TITLE = `E2E Browser Exam ${TS}`;
const MATERIAL_TITLE = `E2E Browser Material ${TS}`;

function yesterdayYyyyMmDd() {
  const d = new Date(Date.now() - 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

test.describe.serial("EduAssist Browser E2E Journeys", () => {
  let pool: pg.Pool;

  test.beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required for Playwright E2E tests");
    }

    pool = new Pool({ connectionString: databaseUrl });
    const adminHash = await bcrypt.hash(PASSWORD, 10);
    await pool.query(
      'INSERT INTO "Admin" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
      [crypto.randomUUID(), ADMIN_EMAIL, adminHash, "E2E Admin"]
    );
  });

  test.afterAll(async () => {
    if (!pool) return;

    await pool
      .query('DELETE FROM "StudyMaterial" WHERE title = $1', [MATERIAL_TITLE])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Exam" WHERE title = $1', [EXAM_TITLE])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Student" WHERE email = $1', [STUDENT_EMAIL])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Teacher" WHERE email = $1', [TEACHER_EMAIL])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Admin" WHERE email = $1', [ADMIN_EMAIL])
      .catch(() => {});
    await pool.end();
  });

  test("landing page renders and unauthenticated protected routes redirect to login", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("EduAssist", { exact: true })).toBeVisible();

    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fadmin%2Fdashboard/);
  });

  test("teacher signs up, creates an exam, and publishes it", async ({
    page,
  }) => {
    await page.goto("/signup");
    await page.getByRole("button", { name: "Teacher" }).click();
    await page.getByPlaceholder("John Doe").fill("E2E Teacher");
    await page.getByPlaceholder("you@example.com").fill(TEACHER_EMAIL);
    const passwordInputs = page.getByPlaceholder("••••••••");
    await passwordInputs.nth(0).fill(PASSWORD);
    await passwordInputs.nth(1).fill(PASSWORD);
    await page.getByRole("button", { name: "Create Account" }).click();

    await expect(page).toHaveURL(/\/teacher\/dashboard/, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "Welcome back, E2E Teacher!" })
    ).toBeVisible();

    await page.getByRole("link", { name: "Create Exam" }).click();
    await expect(page).toHaveURL(/\/teacher\/exam\/create/);

    await page.getByPlaceholder("Exam Title").fill(EXAM_TITLE);
    await page.getByLabel("Duration in minutes").fill("30");
    await page.getByLabel("Available date").fill(yesterdayYyyyMmDd());
    await page.getByLabel("Available time").fill("09:00");

    // Question 1
    await page
      .getByPlaceholder("Question")
      .nth(0)
      .fill("Capital of France?");
    await page.getByPlaceholder("Option 1").nth(0).fill("Paris");
    await page.getByPlaceholder("Option 2").nth(0).fill("Rome");
    await page.getByPlaceholder("Option 3").nth(0).fill("Berlin");
    await page.getByPlaceholder("Option 4").nth(0).fill("Madrid");
    await page.getByLabel("Mark option 1 as correct").nth(0).check();

    // Question 2
    await page.getByRole("button", { name: "Add Question" }).click();
    await page.getByPlaceholder("Question").nth(1).fill("2 + 2 = ?");
    await page.getByPlaceholder("Option 1").nth(1).fill("3");
    await page.getByPlaceholder("Option 2").nth(1).fill("4");
    await page.getByPlaceholder("Option 3").nth(1).fill("5");
    await page.getByPlaceholder("Option 4").nth(1).fill("6");
    await page.getByLabel("Mark option 2 as correct").nth(1).check();

    await page.getByRole("button", { name: "Save Exam" }).click();

    await expect(page).toHaveURL(/\/teacher\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: EXAM_TITLE })).toBeVisible();
    await expect(page.getByText("Draft")).toBeVisible();

    await page.getByRole("button", { name: "Publish" }).first().click();
    await expect(page.getByRole("button", { name: "Close" }).first()).toBeVisible();
  });

  test("student signs up, requests access, teacher approves, and student completes exam with reload persistence", async ({
    browser,
  }) => {
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    try {
      // 1. Student signup
      await studentPage.goto("/signup");
      await studentPage.getByPlaceholder("John Doe").fill("E2E Student");
      await studentPage.getByPlaceholder("you@example.com").fill(STUDENT_EMAIL);
      const stuPw = studentPage.getByPlaceholder("••••••••");
      await stuPw.nth(0).fill(PASSWORD);
      await stuPw.nth(1).fill(PASSWORD);
      await studentPage.getByRole("button", { name: "Create Account" }).click();

      await expect(studentPage).toHaveURL(/\/student\/dashboard/, {
        timeout: 15_000,
      });

      // 2. Request access
      await studentPage.getByRole("link", { name: "Browse Exams" }).click();
      await expect(studentPage).toHaveURL(/\/student\/exam/);

      await studentPage
        .getByPlaceholder("Search by exam title, subject, or instructor...")
        .fill(EXAM_TITLE);
      await expect(studentPage.getByText(EXAM_TITLE)).toBeVisible();

      await studentPage.getByRole("button", { name: "Request Access" }).click();
      await expect(studentPage.getByText("Request Pending")).toBeVisible();

      // 3. Teacher logs in and approves student
      const teacherCtx = await browser.newContext();
      const teacherPage = await teacherCtx.newPage();
      try {
        await teacherPage.goto("/login");
        await teacherPage.getByRole("button", { name: "Teacher" }).click();
        await teacherPage.getByLabel("Email Address").fill(TEACHER_EMAIL);
        await teacherPage.getByLabel("Password").fill(PASSWORD);
        await teacherPage.getByRole("button", { name: "Sign In" }).click();
        await expect(teacherPage).toHaveURL(/\/teacher\/dashboard/, {
          timeout: 15_000,
        });

        await teacherPage
          .getByRole("link", { name: "Manage Students" })
          .click();
        await expect(teacherPage).toHaveURL(/\/teacher\/exam\/access/);

        await teacherPage.getByText(EXAM_TITLE).click();
        await expect(teacherPage.getByText(STUDENT_EMAIL)).toBeVisible();
        await teacherPage.getByRole("button", { name: "Approve" }).click();
        await expect(
          teacherPage.getByText("Approved", { exact: true }).first()
        ).toBeVisible();
      } finally {
        await teacherCtx.close();
      }

      // 4. Student takes exam, reloads mid-exam, submits, views Answer Review
      await studentPage.goto("/student/dashboard");
      const examCardButton = studentPage.getByRole("button", {
        name: new RegExp(EXAM_TITLE),
      });
      await expect(examCardButton).toBeVisible();
      await examCardButton.click();

      await expect(studentPage).toHaveURL(/\/student\/exam\/details\//);
      const detailsUrl = studentPage.url();

      await studentPage.getByRole("button", { name: "Start Exam" }).click();
      await expect(studentPage).toHaveURL(/\/student\/exam\/take\//);

      await expect(studentPage.getByText("Capital of France?")).toBeVisible();
      await studentPage.getByRole("button", { name: "Paris" }).click();
      await studentPage.getByRole("button", { name: "Next" }).click();
      await expect(studentPage.getByText("2 + 2 = ?")).toBeVisible();

      // Reload mid-exam and verify Zustand + /start persistence
      await studentPage.reload();
      await expect(studentPage.getByText("Question 2 of 2")).toBeVisible({
        timeout: 15_000,
      });
      await expect(studentPage.getByText("1/2")).toBeVisible();

      await studentPage.getByRole("button", { name: "5", exact: true }).click();
      await studentPage.getByRole("button", { name: "Submit Exam" }).click();
      await studentPage.getByRole("button", { name: "Submit", exact: true }).click();

      await expect(studentPage).toHaveURL(/\/student\/exam\/result\//, {
        timeout: 15_000,
      });
      await expect(studentPage.getByText("50%")).toBeVisible();
      await expect(studentPage.getByText("1/2")).toBeVisible();
      await expect(studentPage.getByText("Answer Review")).toBeVisible();
      await expect(studentPage.getByText("Capital of France?")).toBeVisible();
      await expect(studentPage.getByText("2 + 2 = ?")).toBeVisible();

      // Revisiting details shows View Result instead of Start Exam
      await studentPage.goto(detailsUrl);
      await expect(
        studentPage.getByRole("button", { name: "View Result" })
      ).toBeVisible();
    } finally {
      await studentCtx.close();
    }
  });

  test("admin adds study material and student can view it", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();

    try {
      await adminPage.goto("/login");
      await adminPage.getByRole("button", { name: "Admin" }).click();
      await adminPage.getByLabel("Email Address").fill(ADMIN_EMAIL);
      await adminPage.getByLabel("Password").fill(PASSWORD);
      await adminPage.getByRole("button", { name: "Sign In" }).click();
      await expect(adminPage).toHaveURL(/\/admin\/dashboard/, {
        timeout: 15_000,
      });

      await adminPage.getByRole("button", { name: "Materials" }).click();
      await adminPage.getByRole("button", { name: "Add Material" }).click();
      await adminPage.getByLabel("Material title").fill(MATERIAL_TITLE);
      await adminPage.getByLabel("Material subject").fill("E2E Testing");
      await adminPage.getByLabel("Material type").selectOption("PDF");
      await adminPage
        .getByLabel("Material file URL")
        .fill("https://example.com/e2e-guide.pdf");
      await adminPage.getByRole("button", { name: "Save" }).click();

      await expect(
        adminPage.getByRole("heading", { name: MATERIAL_TITLE })
      ).toBeVisible();
    } finally {
      await adminCtx.close();
    }

    const stuCtx = await browser.newContext();
    const stuPage = await stuCtx.newPage();
    try {
      await stuPage.goto("/login");
      await stuPage.getByLabel("Email Address").fill(STUDENT_EMAIL);
      await stuPage.getByLabel("Password").fill(PASSWORD);
      await stuPage.getByRole("button", { name: "Sign In" }).click();
      await expect(stuPage).toHaveURL(/\/student\/dashboard/, {
        timeout: 15_000,
      });

      await stuPage.goto("/student/studyMaterial");
      await expect(
        stuPage.getByRole("heading", { name: MATERIAL_TITLE })
      ).toBeVisible();
    } finally {
      await stuCtx.close();
    }
  });
});
