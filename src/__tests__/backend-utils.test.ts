import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildPaginationMeta, parsePagination } from "@/lib/pagination";
import {
  checkRateLimit,
  getClientIp,
  resetMemoryRateLimitStore,
} from "@/lib/rate-limit";

describe("pagination helpers", () => {
  it("parses defaults and clamps invalid or out-of-range values", () => {
    expect(parsePagination("https://example.com/api/exams")).toEqual({
      page: 1,
      limit: 20,
      skip: 0,
    });

    expect(
      parsePagination("https://example.com/api/exams?page=-2&limit=500", {
        limit: 50,
        maxLimit: 100,
      })
    ).toEqual({
      page: 1,
      limit: 100,
      skip: 0,
    });

    expect(
      parsePagination("https://example.com/api/exams?page=3&limit=25")
    ).toEqual({
      page: 3,
      limit: 25,
      skip: 50,
    });
  });

  it("builds accurate pagination metadata", () => {
    expect(buildPaginationMeta(0, 1, 20)).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    });

    expect(buildPaginationMeta(45, 2, 20)).toEqual({
      page: 2,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });

    expect(buildPaginationMeta(40, 2, 20)).toEqual({
      page: 2,
      limit: 20,
      total: 40,
      totalPages: 2,
      hasNext: false,
      hasPrev: true,
    });
  });
});

describe("rate limiter helpers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetMemoryRateLimitStore();
  });

  afterEach(() => {
    resetMemoryRateLimitStore();
    vi.useRealTimers();
  });

  it("extracts client IP from proxy headers", () => {
    const req1 = new Request("http://localhost:3000/api/auth/signup", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req1)).toBe("203.0.113.10");

    const req2 = new Request("http://localhost:3000/api/auth/signup", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(getClientIp(req2)).toBe("198.51.100.7");

    const req3 = new Request("http://localhost:3000/api/auth/signup");
    expect(getClientIp(req3)).toBe("unknown");
  });

  it("allows up to limit and resets after windowMs", async () => {
    const first = await checkRateLimit("signup:1.2.3.4", {
      limit: 2,
      windowMs: 60_000,
    });
    const second = await checkRateLimit("signup:1.2.3.4", {
      limit: 2,
      windowMs: 60_000,
    });
    const third = await checkRateLimit("signup:1.2.3.4", {
      limit: 2,
      windowMs: 60_000,
    });

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);

    vi.advanceTimersByTime(60_001);

    const afterWindow = await checkRateLimit("signup:1.2.3.4", {
      limit: 2,
      windowMs: 60_000,
    });
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(1);
  });
});
