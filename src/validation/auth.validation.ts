import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Invalid email address")),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(100),
  role: z.enum(["student", "teacher"]),
});
