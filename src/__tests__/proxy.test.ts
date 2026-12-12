import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

import { proxy } from "@/proxy";

describe("Next.js 16 proxy route protection", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  it("redirects unauthenticated requests to /login with callbackUrl", async () => {
    getTokenMock.mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/admin/dashboard");
    const res = await proxy(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?callbackUrl=%2Fadmin%2Fdashboard"
    );
  });

  it("redirects mismatched roles to their own dashboard", async () => {
    getTokenMock.mockResolvedValue({ id: "u1", role: "student" });
    const adminReq = new NextRequest("http://localhost:3000/admin/dashboard");
    const adminRes = await proxy(adminReq);

    expect(adminRes.status).toBe(307);
    expect(adminRes.headers.get("location")).toBe(
      "http://localhost:3000/student/dashboard"
    );

    getTokenMock.mockResolvedValue({ id: "u2", role: "teacher" });
    const studentReq = new NextRequest("http://localhost:3000/student/exam");
    const studentRes = await proxy(studentReq);

    expect(studentRes.status).toBe(307);
    expect(studentRes.headers.get("location")).toBe(
      "http://localhost:3000/teacher/dashboard"
    );
  });

  it("allows requests when token role matches route prefix", async () => {
    getTokenMock.mockResolvedValue({ id: "a1", role: "admin" });
    const adminRes = await proxy(
      new NextRequest("http://localhost:3000/admin/dashboard")
    );
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get("location")).toBeNull();

    getTokenMock.mockResolvedValue({ id: "t1", role: "teacher" });
    const teacherRes = await proxy(
      new NextRequest("http://localhost:3000/teacher/dashboard")
    );
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.headers.get("location")).toBeNull();

    getTokenMock.mockResolvedValue({ id: "s1", role: "student" });
    const studentRes = await proxy(
      new NextRequest("http://localhost:3000/student/dashboard")
    );
    expect(studentRes.status).toBe(200);
    expect(studentRes.headers.get("location")).toBeNull();
  });
});
