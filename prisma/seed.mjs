import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcrypt";
import pg from "pg";

const { Pool } = pg;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run prisma/seed.mjs");
  }

  const pool = new Pool({ connectionString: databaseUrl });

  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL || "admin@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const adminPasswordPlain =
    process.env.SEED_ADMIN_PASSWORD || "change-me-admin";
  const teacherEmail = (
    process.env.SEED_TEACHER_EMAIL || "teacher@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const studentEmail = (
    process.env.SEED_STUDENT_EMAIL || "student@eduassist.local"
  )
    .trim()
    .toLowerCase();
  const defaultPasswordPlain =
    process.env.SEED_DEFAULT_PASSWORD || "password123";

  try {
    const adminHash = await bcrypt.hash(adminPasswordPlain, 12);
    const defaultHash = await bcrypt.hash(defaultPasswordPlain, 12);

    const existingAdmin = await pool.query(
      'SELECT id FROM "Admin" WHERE email = $1',
      [adminEmail]
    );
    if (existingAdmin.rowCount === 0) {
      await pool.query(
        'INSERT INTO "Admin" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
        [crypto.randomUUID(), adminEmail, adminHash, "System Admin"]
      );
    }

    let teacherId;
    const existingTeacher = await pool.query(
      'SELECT id FROM "Teacher" WHERE email = $1',
      [teacherEmail]
    );
    if (existingTeacher.rowCount === 0) {
      teacherId = crypto.randomUUID();
      await pool.query(
        'INSERT INTO "Teacher" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
        [teacherId, teacherEmail, defaultHash, "Sample Teacher"]
      );
    } else {
      teacherId = existingTeacher.rows[0].id;
    }

    let studentId;
    const existingStudent = await pool.query(
      'SELECT id FROM "Student" WHERE email = $1',
      [studentEmail]
    );
    if (existingStudent.rowCount === 0) {
      studentId = crypto.randomUUID();
      await pool.query(
        'INSERT INTO "Student" (id, email, password, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
        [studentId, studentEmail, defaultHash, "Sample Student"]
      );
    } else {
      studentId = existingStudent.rows[0].id;
    }

    const sampleExamTitle = "Sample General Knowledge Exam";
    let examId;
    const existingExam = await pool.query(
      'SELECT id FROM "Exam" WHERE title = $1 AND "createdById" = $2',
      [sampleExamTitle, teacherId]
    );

    if (existingExam.rowCount === 0) {
      examId = crypto.randomUUID();
      await pool.query(
        'INSERT INTO "Exam" (id, title, description, "dueDate", time, duration, status, "createdById", "createdAt", "updatedAt") VALUES ($1, $2, $3, NOW(), NOW()::time, $4, $5, $6, NOW(), NOW())',
        [
          examId,
          sampleExamTitle,
          "Introductory sample exam",
          30,
          "PUBLISHED",
          teacherId,
        ]
      );

      const questions = [
        {
          content: "What is the capital of France?",
          options: ["Berlin", "Madrid", "Paris", "Rome"],
          answer: "Paris",
          order: 1,
        },
        {
          content: "Which data structure uses FIFO ordering?",
          options: ["Stack", "Queue", "Tree", "Graph"],
          answer: "Queue",
          order: 2,
        },
        {
          content: "What is 12 x 12?",
          options: ["124", "132", "144", "156"],
          answer: "144",
          order: 3,
        },
      ];

      for (const q of questions) {
        await pool.query(
          'INSERT INTO "Question" (id, type, content, options, answer, "order", "examId") VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [
            crypto.randomUUID(),
            "multiple_choice",
            q.content,
            JSON.stringify(q.options),
            q.answer,
            q.order,
            examId,
          ]
        );
      }
    } else {
      examId = existingExam.rows[0].id;
    }

    const existingEnrollment = await pool.query(
      'SELECT id FROM "EnrolledExam" WHERE "studentId" = $1 AND "examId" = $2',
      [studentId, examId]
    );
    if (existingEnrollment.rowCount === 0) {
      await pool.query(
        'INSERT INTO "EnrolledExam" (id, title, "studentId", "examId", status, "enrolledAt") VALUES ($1, $2, $3, $4, $5, NOW())',
        [crypto.randomUUID(), sampleExamTitle, studentId, examId, "approved"]
      );
    }

    const materials = [
      {
        title: "Course Syllabus & Exam Guidelines",
        subject: "General",
        type: "PDF",
        fileUrl: "https://example.com/syllabus.pdf",
      },
      {
        title: "Algorithms & Data Structures Reference",
        subject: "Computer Science",
        type: "Link",
        fileUrl: "https://example.com/algorithms-guide",
      },
    ];

    for (const mat of materials) {
      const exists = await pool.query(
        'SELECT id FROM "StudyMaterial" WHERE title = $1',
        [mat.title]
      );
      if (exists.rowCount === 0) {
        await pool.query(
          'INSERT INTO "StudyMaterial" (id, title, subject, type, "fileUrl", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, NOW(), NOW())',
          [
            crypto.randomUUID(),
            mat.title,
            mat.subject,
            mat.type,
            mat.fileUrl,
          ]
        );
      }
    }

    console.log("Seed completed successfully.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
