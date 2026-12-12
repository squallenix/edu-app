-- Persist server-side exam start timestamp for timer enforcement
ALTER TABLE "EnrolledExam"
  ADD COLUMN "startedAt" TIMESTAMP(3);
