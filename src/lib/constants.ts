export const SYSTEM_TEACHER_EMAIL = "system-admin@eduassist.local";

export type UserRole = "student" | "teacher" | "admin";

export const VALID_ROLES: readonly UserRole[] = [
  "student",
  "teacher",
  "admin",
] as const;

export function isValidRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (VALID_ROLES as readonly string[]).includes(value)
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
