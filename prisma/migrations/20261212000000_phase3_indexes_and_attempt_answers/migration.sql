-- Drop redundant non-unique email indexes (unique constraints already provide B-tree indexes)
DROP INDEX IF EXISTS "Student_email_idx";
DROP INDEX IF EXISTS "Teacher_email_idx";
DROP INDEX IF EXISTS "Admin_email_idx";

-- Persist student answers and exact correct count for exam result review
ALTER TABLE "EnrolledExam"
  ADD COLUMN "answers" JSONB,
  ADD COLUMN "correctCount" INTEGER;

-- Add composite indexes for common dashboard and exam listing queries
CREATE INDEX "Exam_status_createdAt_idx" ON "Exam"("status", "createdAt");
CREATE INDEX "EnrolledExam_studentId_status_idx" ON "EnrolledExam"("studentId", "status");
