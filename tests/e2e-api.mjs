import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import pg from "pg";

const { Pool } = pg;

const BASE_URL = (
  process.env.E2E_BASE_URL || "http://127.0.0.1:3000"
).replace(/\/+$/, "");

const TS = Date.now();
const PASS = "TestPass123!";

const ADMIN_EMAIL = `e2e-api-admin-${TS}@test.local`;
const TEACHER_EMAIL = `e2e-api-teacher-${TS}@test.local`;
const STUDENT1_EMAIL = `e2e-api-student1-${TS}@test.local`;
const STUDENT2_EMAIL = `e2e-api-student2-${TS}@test.local`;

const createdMaterialTitle = `E2E API Material ${TS}`;
const teacherExamTitle = `E2E API Teacher Exam ${TS}`;
const futureExamTitle = `E2E API Future Exam ${TS}`;
const adminExamTitle = `E2E API Admin Exam ${TS}`;

function localYyyyMmDd(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

class CookieClient {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }

  _saveCookies(res) {
    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [];
    for (const raw of setCookies) {
      const pair = raw.split(";")[0];
      const eq = pair.indexOf("=");
      if (eq > 0) {
        const k = pair.slice(0, eq).trim();
        const v = pair.slice(eq + 1).trim();
        if (v === "") {
          this.cookies.delete(k);
        } else {
          this.cookies.set(k, v);
        }
      }
    }
  }

  _cookieHeader() {
    if (this.cookies.size === 0) return "";
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  async req(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const cookieHeader = this._cookieHeader();
    if (cookieHeader) {
      headers.set("cookie", cookieHeader);
    }

    const res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
      redirect: options.redirect ?? "manual",
    });
    this._saveCookies(res);

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    return { status: res.status, headers: res.headers, json, text };
  }

  async login(email, password, role) {
    const csrfRes = await this.req("/api/auth/csrf");
    assert.equal(csrfRes.status, 200, `${this.name} csrf failed`);
    const csrfToken = csrfRes.json?.csrfToken;
    assert.ok(csrfToken, `${this.name} missing csrfToken`);

    const form = new URLSearchParams({
      csrfToken,
      email,
      password,
      role,
      callbackUrl: `${BASE_URL}/`,
      json: "true",
    });

    return this.req("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
  }
}

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.error(`FAIL  ${name}: ${err.message}`);
    throw err;
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to run tests/e2e-api.mjs");
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const anon = new CookieClient("anon");
  const admin = new CookieClient("admin");
  const teacher = new CookieClient("teacher");
  const student1 = new CookieClient("student1");
  const student2 = new CookieClient("student2");

  let adminId = "";
  let student1Id = "";
  let student2Id = "";
  let teacherExamId = "";
  let futureExamId = "";
  let adminExamId = "";
  let teacherAttemptId = "";
  let materialId = "";

  try {
    await check("GET /api/health -> 200 ok", async () => {
      const res = await anon.req("/api/health");
      assert.equal(res.status, 200);
      assert.equal(res.json?.status, "ok");
    });

    await check(
      "POST /api/auth/signup blocks admin (403) & invalid input (400)",
      async () => {
        const rAdmin = await anon.req("/api/auth/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: "Hacker",
            email: ADMIN_EMAIL,
            password: PASS,
            role: "admin",
          }),
        });
        assert.equal(rAdmin.status, 403);

        const rBad = await anon.req("/api/auth/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: "",
            email: "bad",
            password: "123",
            role: "student",
          }),
        });
        assert.equal(rBad.status, 400);
      }
    );

    await check(
      "POST /api/auth/signup creates teacher, student1, student2 (201) & blocks duplicate (409)",
      async () => {
        for (const [email, fullName, role] of [
          [TEACHER_EMAIL, "API Teacher", "teacher"],
          [STUDENT1_EMAIL, "API Student One", "student"],
          [STUDENT2_EMAIL, "API Student Two", "student"],
        ]) {
          const res = await anon.req("/api/auth/signup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ fullName, email, password: PASS, role }),
          });
          assert.equal(res.status, 201, `signup ${role}: ${res.text}`);
          if (role === "student") {
            if (!student1Id) student1Id = res.json.user.id;
            else student2Id = res.json.user.id;
          }
        }

        const dup = await anon.req("/api/auth/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: "Dup",
            email: STUDENT1_EMAIL,
            password: PASS,
            role: "teacher",
          }),
        });
        assert.equal(dup.status, 409);
      }
    );

    await check(
      "NextAuth login (admin, teacher, student1, student2) + blocks system-admin + proxy RBAC",
      async () => {
        adminId = crypto.randomUUID();
        const adminHash = await bcrypt.hash(PASS, 10);
        await pool.query(
          'INSERT INTO "Admin" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
          [adminId, ADMIN_EMAIL, adminHash, "API Admin"]
        );

        const sysClient = new CookieClient("sys");
        const sysRes = await sysClient.login(
          "system-admin@eduassist.local",
          "system-owned-account",
          "teacher"
        );
        const sysSess = await sysClient.req("/api/auth/session");
        assert.equal(
          sysSess.json?.user,
          undefined,
          `system-admin should not log in (${sysRes.status})`
        );

        for (const [c, email, role] of [
          [admin, ADMIN_EMAIL, "admin"],
          [teacher, TEACHER_EMAIL, "teacher"],
          [student1, STUDENT1_EMAIL, "student"],
          [student2, STUDENT2_EMAIL, "student"],
        ]) {
          await c.login(email, PASS, role);
          const sess = await c.req("/api/auth/session");
          assert.equal(sess.status, 200);
          assert.equal(sess.json?.user?.email, email);
          assert.equal(sess.json?.user?.role, role);
        }

        const unauthPage = await anon.req("/admin/dashboard");
        assert.equal(unauthPage.status, 307);
        assert.ok(
          unauthPage.headers.get("location")?.includes("/login?callbackUrl=")
        );

        const wrongRolePage = await student1.req("/admin/dashboard");
        assert.equal(wrongRolePage.status, 307);
        assert.ok(
          wrongRolePage.headers.get("location")?.endsWith("/student/dashboard")
        );
      }
    );

    await check("Unauthenticated (401) & cross-role (403) API guards", async () => {
      for (const p of [
        "/api/exams",
        "/api/materials",
        "/api/student/dashboard",
        "/api/teacher/dashboard",
        "/api/admin/dashboard",
        "/api/admin/materials",
      ]) {
        const r = await anon.req(p);
        assert.equal(r.status, 401, `expected 401 on ${p}, got ${r.status}`);
      }

      assert.equal((await student1.req("/api/admin/dashboard")).status, 403);
      assert.equal((await student1.req("/api/teacher/dashboard")).status, 403);
      assert.equal((await teacher.req("/api/admin/dashboard")).status, 403);
      assert.equal((await teacher.req("/api/student/dashboard")).status, 403);
    });

    await check(
      "POST /api/exams validates (400), forbids student (403), creates teacher/future/admin exams (201)",
      async () => {
        const bad = await teacher.req("/api/exams", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: "", duration: 0, questions: [] }),
        });
        assert.equal(bad.status, 400);

        const forbid = await student1.req("/api/exams", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: "Nope",
            duration: 10,
            availableDate: localYyyyMmDd(-1),
            availableTime: "09:00",
            questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: 0 }],
          }),
        });
        assert.equal(forbid.status, 403);

        const makeBody = (title, offsetDays) => ({
          title,
          duration: 30,
          availableDate: localYyyyMmDd(offsetDays),
          availableTime: "09:00",
          questions: [
            {
              question: "Capital of France?",
              options: ["Paris", "Rome", "Berlin", "Madrid"],
              correctAnswer: 0,
            },
            {
              question: "2 + 2 = ?",
              options: ["3", "4", "5", "6"],
              correctAnswer: 1,
            },
          ],
        });

        const r1 = await teacher.req("/api/exams", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(makeBody(teacherExamTitle, -1)),
        });
        assert.equal(r1.status, 201, r1.text);
        teacherExamId = r1.json.exam.id;

        const r2 = await teacher.req("/api/exams", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(makeBody(futureExamTitle, 2)),
        });
        assert.equal(r2.status, 201, r2.text);
        futureExamId = r2.json.exam.id;

        const r3 = await admin.req("/api/exams", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(makeBody(adminExamTitle, -1)),
        });
        assert.equal(r3.status, 201, r3.text);
        adminExamId = r3.json.exam.id;
      }
    );

    await check(
      "PATCH /api/teacher/exam/[id]/status & /api/admin/exams/[id]/status",
      async () => {
        const pub1 = await teacher.req(
          `/api/teacher/exam/${teacherExamId}/status`,
          { method: "PATCH" }
        );
        assert.equal(pub1.status, 200);
        assert.equal(pub1.json.exam.status, "PUBLISHED");

        const pub2 = await teacher.req(
          `/api/teacher/exam/${futureExamId}/status`,
          { method: "PATCH" }
        );
        assert.equal(pub2.status, 200);
        assert.equal(pub2.json.exam.status, "PUBLISHED");

        const notOwned = await teacher.req(
          `/api/teacher/exam/${adminExamId}/status`,
          { method: "PATCH" }
        );
        assert.equal(notOwned.status, 404);

        const stuForbid = await student1.req(
          `/api/admin/exams/${adminExamId}/status`,
          { method: "PATCH" }
        );
        assert.equal(stuForbid.status, 403);

        const pubAdmin = await admin.req(
          `/api/admin/exams/${adminExamId}/status`,
          { method: "PATCH" }
        );
        assert.equal(pubAdmin.status, 200);
        assert.equal(pubAdmin.json.exam.status, "PUBLISHED");
      }
    );

    await check("GET /api/exams supports pagination & search", async () => {
      const res = await student1.req(
        `/api/exams?page=1&limit=10&search=${encodeURIComponent(
          teacherExamTitle
        )}`
      );
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json?.data));
      assert.equal(res.json.data.length, 1);
      assert.equal(res.json.data[0]._id, teacherExamId);
      assert.equal(res.json.pagination.page, 1);
      assert.equal(res.json.pagination.limit, 10);
    });

    await check(
      "Exam access request -> teacher list -> validation -> approve/reject",
      async () => {
        for (const [c, eid] of [
          [student1, teacherExamId],
          [student2, teacherExamId],
          [student1, futureExamId],
        ]) {
          const r = await c.req(`/api/exams/${eid}/request-access`, {
            method: "POST",
          });
          assert.equal(r.status, 200, r.text);
        }

        const list = await teacher.req("/api/teacher/exam-access");
        assert.equal(list.status, 200);
        const found = list.json.data.find((e) => e._id === teacherExamId);
        assert.ok(found && found.students.length === 2);

        const badApprove = await teacher.req(
          `/api/teacher/exam-access/${teacherExamId}/approve`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          }
        );
        assert.equal(badApprove.status, 400);

        const badReject = await teacher.req(
          `/api/teacher/exam-access/${teacherExamId}/reject`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ studentId: "   " }),
          }
        );
        assert.equal(badReject.status, 400);

        assert.equal(
          (
            await teacher.req(
              `/api/teacher/exam-access/${teacherExamId}/approve`,
              {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ studentId: student1Id }),
              }
            )
          ).status,
          200
        );
        assert.equal(
          (
            await teacher.req(
              `/api/teacher/exam-access/${futureExamId}/approve`,
              {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ studentId: student1Id }),
              }
            )
          ).status,
          200
        );
        assert.equal(
          (
            await teacher.req(
              `/api/teacher/exam-access/${teacherExamId}/reject`,
              {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ studentId: student2Id }),
              }
            )
          ).status,
          200
        );
      }
    );

    await check(
      "GET /api/exams/[id] enforces access & hides questions before availableAt",
      async () => {
        const rejected = await student2.req(`/api/exams/${teacherExamId}`);
        assert.equal(rejected.status, 403);

        const future = await student1.req(`/api/exams/${futureExamId}`);
        assert.equal(future.status, 200);
        assert.equal(future.json.data.canTake, false);
        assert.equal(future.json.data.questionCount, 2);
        assert.deepEqual(future.json.data.questions, []);

        const open = await student1.req(`/api/exams/${teacherExamId}`);
        assert.equal(open.status, 200);
        assert.equal(open.json.data.canTake, true);
        assert.equal(open.json.data.questions.length, 2);
        assert.equal(open.json.data.questions[0].answer, undefined);

        const adminOpen = await student1.req(`/api/exams/${adminExamId}`);
        assert.equal(adminOpen.status, 200);
        assert.equal(adminOpen.json.data.canTake, true);
      }
    );

    await check(
      "POST /api/exams/[id]/start & /submit enforce clock, block retakes & expired attempts",
      async () => {
        const beforeStart = await student1.req(
          `/api/exams/${teacherExamId}/submit`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ answers: { 1: "Paris", 2: "4" } }),
          }
        );
        assert.equal(beforeStart.status, 400);

        const s1 = await student1.req(`/api/exams/${teacherExamId}/start`, {
          method: "POST",
        });
        assert.equal(s1.status, 200, s1.text);
        const s2 = await student1.req(`/api/exams/${teacherExamId}/start`, {
          method: "POST",
        });
        assert.equal(s2.status, 200);
        assert.equal(s1.json.startedAt, s2.json.startedAt);

        const sub = await student1.req(`/api/exams/${teacherExamId}/submit`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ answers: { 1: "Paris", 2: "5" } }),
        });
        assert.equal(sub.status, 200, sub.text);
        assert.equal(sub.json.score, 50);
        teacherAttemptId = sub.json.attemptId;

        const dupSub = await student1.req(
          `/api/exams/${teacherExamId}/submit`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ answers: { 1: "Paris", 2: "4" } }),
          }
        );
        assert.equal(dupSub.status, 409);

        const rejectCompleted = await teacher.req(
          `/api/teacher/exam-access/${teacherExamId}/reject`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ studentId: student1Id }),
          }
        );
        assert.equal(rejectCompleted.status, 409);

        const startAdmin = await student1.req(
          `/api/exams/${adminExamId}/start`,
          {
            method: "POST",
          }
        );
        assert.equal(startAdmin.status, 200, startAdmin.text);

        await pool.query(
          'UPDATE "EnrolledExam" SET "startedAt" = NOW() - INTERVAL \'40 minutes\' WHERE id = $1',
          [startAdmin.json.attemptId]
        );

        const expiredSub = await student1.req(
          `/api/exams/${adminExamId}/submit`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ answers: { 1: "Paris", 2: "4" } }),
          }
        );
        assert.equal(expiredSub.status, 403);
        assert.match(expiredSub.json?.error || "", /time limit exceeded/i);
      }
    );

    await check(
      "GET /api/exam-attempts/[id] returns Answer Review to owner & 404 to others",
      async () => {
        const res = await student1.req(
          `/api/exam-attempts/${teacherAttemptId}`
        );
        assert.equal(res.status, 200, res.text);
        assert.equal(res.json.data.score, 50);
        assert.equal(res.json.data.correctAnswers, 1);
        assert.equal(res.json.data.totalQuestions, 2);
        assert.equal(res.json.data.questions.length, 2);
        assert.equal(res.json.data.questions[0].isCorrect, true);
        assert.equal(res.json.data.questions[1].isCorrect, false);

        const other = await student2.req(
          `/api/exam-attempts/${teacherAttemptId}`
        );
        assert.equal(other.status, 404);
      }
    );

    await check(
      "Student, Teacher, and Admin dashboard APIs return expected shapes",
      async () => {
        const sd = await student1.req("/api/student/dashboard");
        assert.equal(sd.status, 200);
        assert.ok(
          sd.json.recentResults.some((r) => r.attemptId === teacherAttemptId)
        );

        const td = await teacher.req("/api/teacher/dashboard");
        assert.equal(td.status, 200);
        assert.equal(td.json.stats.activeExams, 2);
        assert.ok(td.json.recentActivity.length >= 1);

        const ad = await admin.req("/api/admin/dashboard?page=1&limit=10");
        assert.equal(ad.status, 200);
        assert.ok(ad.json.pagination?.exams && ad.json.pagination?.users);
        assert.ok(
          ad.json.exams.some(
            (e) => e.id === adminExamId && e.status === "PUBLISHED"
          )
        );
      }
    );

    await check(
      "Admin & Student Study Materials CRUD + URL validation + pagination",
      async () => {
        const badMat = await admin.req("/api/admin/materials", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: "Bad Material",
            subject: "Security",
            type: "Link",
            fileUrl: "javascript:alert(1)",
          }),
        });
        assert.equal(badMat.status, 400);

        const okMat = await admin.req("/api/admin/materials", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: createdMaterialTitle,
            subject: "Testing",
            type: "PDF",
            fileUrl: "https://example.com/guide.pdf",
          }),
        });
        assert.equal(okMat.status, 201, okMat.text);
        materialId = okMat.json.id;

        const adminMats = await admin.req(
          "/api/admin/materials?page=1&limit=10"
        );
        assert.equal(adminMats.status, 200);
        assert.ok(adminMats.headers.get("x-total-count"));
        assert.ok(adminMats.json.some((m) => m.id === materialId));

        const stuMats = await student1.req(
          "/api/materials?page=1&limit=10&subject=Testing"
        );
        assert.equal(stuMats.status, 200);
        assert.ok(stuMats.json.materials.some((m) => m._id === materialId));
        assert.ok(stuMats.json.pagination);

        const delMat = await admin.req(`/api/admin/materials/${materialId}`, {
          method: "DELETE",
        });
        assert.equal(delMat.status, 200);

        const delMat404 = await admin.req(
          `/api/admin/materials/${materialId}`,
          { method: "DELETE" }
        );
        assert.equal(delMat404.status, 404);
      }
    );

    await check(
      "DELETE /api/admin/exams/[id] and /api/admin/users/[id] + 404 on repeat",
      async () => {
        const delExam = await admin.req(`/api/admin/exams/${adminExamId}`, {
          method: "DELETE",
        });
        assert.equal(delExam.status, 200);
        const delExam404 = await admin.req(`/api/admin/exams/${adminExamId}`, {
          method: "DELETE",
        });
        assert.equal(delExam404.status, 404);

        const delUser = await admin.req(`/api/admin/users/${student2Id}`, {
          method: "DELETE",
        });
        assert.equal(delUser.status, 200);
        const delUser404 = await admin.req(`/api/admin/users/${student2Id}`, {
          method: "DELETE",
        });
        assert.equal(delUser404.status, 404);
      }
    );

    console.log(`\nALL ${results.length} API E2E TEST GROUPS PASSED.`);
  } finally {
    await pool
      .query('DELETE FROM "StudyMaterial" WHERE title = $1', [
        createdMaterialTitle,
      ])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Exam" WHERE id = ANY($1)', [
        [teacherExamId, futureExamId, adminExamId].filter(Boolean),
      ])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Student" WHERE email = ANY($1)', [
        [STUDENT1_EMAIL, STUDENT2_EMAIL],
      ])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Teacher" WHERE email = $1', [TEACHER_EMAIL])
      .catch(() => {});
    await pool
      .query('DELETE FROM "Admin" WHERE email = $1', [ADMIN_EMAIL])
      .catch(() => {});
    await pool.end();
    console.log("Synthetic API E2E data cleaned up.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
