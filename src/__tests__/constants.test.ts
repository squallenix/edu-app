import { describe, expect, it } from "vitest";

import {
  isSafeHttpUrl,
  isValidRole,
  normalizeEmail,
} from "@/lib/constants";

describe("constants helpers", () => {
  it("validates allowed user roles", () => {
    expect(isValidRole("student")).toBe(true);
    expect(isValidRole("teacher")).toBe(true);
    expect(isValidRole("admin")).toBe(true);

    expect(isValidRole("superuser")).toBe(false);
    expect(isValidRole("")).toBe(false);
    expect(isValidRole(null)).toBe(false);
    expect(isValidRole(123)).toBe(false);
  });

  it("normalizes email casing and whitespace", () => {
    expect(normalizeEmail("  Student@Example.COM \n")).toBe(
      "student@example.com"
    );
  });

  it("allows only http and https URLs", () => {
    expect(isSafeHttpUrl("https://example.com/file.pdf")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000/doc")).toBe(true);

    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false
    );
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpUrl("not-a-url")).toBe(false);
  });
});
