import { z } from "zod";

export const createExamSchema = z.object({
  title: z
    .string()
    .min(3, "Title must be at least 3 characters")
    .max(100),

  description: z.string().max(1000).optional(),

  dueDate: z.coerce.date(),

  createdById: z.string().cuid(),
});

export const updateExamSchema = createExamSchema.partial();

export const examQuestionInputSchema = z
  .object({
    question: z.string().trim().min(1, "Question text is required"),
    options: z
      .array(z.string().trim().min(1, "Option cannot be empty"))
      .min(2, "Each question must have at least 2 options"),
    correctAnswer: z.number().int().min(0),
  })
  .refine((q) => q.correctAnswer < q.options.length, {
    message: "correctAnswer index is out of bounds",
  });

export const createExamPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Exam title is required")
    .max(200, "Exam title is too long"),
  duration: z
    .number()
    .finite()
    .int()
    .positive("Duration must be a positive number of minutes")
    .max(600, "Duration cannot exceed 600 minutes"),
  availableDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid availableDate format"),
  availableTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid availableTime format"),
  questions: z
    .array(examQuestionInputSchema)
    .min(1, "At least one question is required"),
});

export const submitExamSchema = z.object({
  answers: z.record(z.string(), z.string()).default({}),
});

export const examAccessActionSchema = z.object({
  studentId: z.string().trim().min(1, "Valid studentId is required"),
});

export const updateExamStatusSchema = z.object({
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]).optional(),
});
