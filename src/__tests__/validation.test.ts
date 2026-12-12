import { describe, expect, it } from "vitest";

import { signupSchema } from "@/validation/auth.validation";
import {
  createExamPayloadSchema,
  examAccessActionSchema,
  submitExamSchema,
  updateExamStatusSchema,
} from "@/validation/exam.validation";
import { createStudyMaterialSchema } from "@/validation/studyMaterial.validation";

describe("auth validation schemas", () => {
  it("accepts valid student/teacher signup and normalizes fields", () => {
    const parsed = signupSchema.safeParse({
      fullName: "  Ada Lovelace ",
      email: "  Ada@Example.COM ",
      password: "secret123",
      role: "teacher",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.fullName).toBe("Ada Lovelace");
      expect(parsed.data.email).toBe("ada@example.com");
      expect(parsed.data.role).toBe("teacher");
    }
  });

  it("rejects admin signup, short passwords, and invalid emails", () => {
    expect(
      signupSchema.safeParse({
        fullName: "Admin",
        email: "admin@example.com",
        password: "secret123",
        role: "admin",
      }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({
        fullName: "Student",
        email: "student@example.com",
        password: "123",
        role: "student",
      }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({
        fullName: "Student",
        email: "invalid-email",
        password: "secret123",
        role: "student",
      }).success
    ).toBe(false);
  });
});

describe("exam validation schemas", () => {
  it("validates exam creation payloads", () => {
    const valid = createExamPayloadSchema.safeParse({
      title: "Midterm Algebra",
      duration: 45,
      availableDate: "2026-12-15",
      availableTime: "09:30",
      questions: [
        {
          question: "What is 2 + 2?",
          options: ["3", "4", "5", "6"],
          correctAnswer: 1,
        },
      ],
    });

    expect(valid.success).toBe(true);

    expect(
      createExamPayloadSchema.safeParse({
        title: "Empty",
        duration: 45,
        availableDate: "2026-12-15",
        availableTime: "09:30",
        questions: [],
      }).success
    ).toBe(false);

    expect(
      createExamPayloadSchema.safeParse({
        title: "Out of bounds",
        duration: 45,
        availableDate: "2026-12-15",
        availableTime: "09:30",
        questions: [
          {
            question: "Q1",
            options: ["A", "B"],
            correctAnswer: 2,
          },
        ],
      }).success
    ).toBe(false);

    expect(
      createExamPayloadSchema.safeParse({
        title: "Bad duration",
        duration: 0,
        availableDate: "2026/12/15",
        availableTime: "9:30",
        questions: [
          {
            question: "Q1",
            options: ["A", "B"],
            correctAnswer: 0,
          },
        ],
      }).success
    ).toBe(false);
  });

  it("validates submit, access action, and status schemas", () => {
    const emptySubmit = submitExamSchema.safeParse({});
    expect(emptySubmit.success).toBe(true);
    if (emptySubmit.success) {
      expect(emptySubmit.data.answers).toEqual({});
    }

    const accessParsed = examAccessActionSchema.safeParse({
      studentId: "  stu_123 ",
    });
    expect(accessParsed.success).toBe(true);
    if (accessParsed.success) {
      expect(accessParsed.data.studentId).toBe("stu_123");
    }

    expect(examAccessActionSchema.safeParse({ studentId: "   " }).success).toBe(
      false
    );
    expect(
      updateExamStatusSchema.safeParse({ status: "PUBLISHED" }).success
    ).toBe(true);
    expect(
      updateExamStatusSchema.safeParse({ status: "ARCHIVED" }).success
    ).toBe(false);
  });
});

describe("study material validation schema", () => {
  it("transforms blank URL to null and rejects unsafe protocols", () => {
    const blankUrl = createStudyMaterialSchema.safeParse({
      title: "Week 1 Notes",
      subject: "Mathematics",
      type: "PDF",
      fileUrl: "   ",
    });

    expect(blankUrl.success).toBe(true);
    if (blankUrl.success) {
      expect(blankUrl.data.fileUrl).toBeNull();
    }

    expect(
      createStudyMaterialSchema.safeParse({
        title: "Malicious Link",
        subject: "Security",
        type: "Link",
        fileUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);
  });
});
