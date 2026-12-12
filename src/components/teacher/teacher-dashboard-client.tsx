"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { signOut } from "next-auth/react";
import {
  BookOpen,
  FileText,
  Users,
  Trophy,
  Calendar,
  Clock,
  PlusCircle,
  LogOut,
  UserCheck,
} from "lucide-react";

import type {
  TeacherDashboardData,
  TeacherExamDto,
} from "@/lib/dashboard-queries";
import { apiFetcher } from "@/lib/fetcher";
import { useUiStore } from "@/stores/ui-store";

const getStatusBadge = (status: TeacherExamDto["status"]) => {
  switch (status) {
    case "PUBLISHED":
      return "bg-green-100 text-green-700";
    case "DRAFT":
      return "bg-amber-100 text-amber-700";
    case "CLOSED":
      return "bg-gray-100 text-gray-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const formatStatus = (status: TeacherExamDto["status"]) => {
  switch (status) {
    case "PUBLISHED":
      return "Published";
    case "DRAFT":
      return "Draft";
    case "CLOSED":
      return "Closed";
  }
};

export default function TeacherDashboardClient({
  initialData,
}: {
  initialData: TeacherDashboardData;
}) {
  const addToast = useUiStore((state) => state.addToast);
  const [togglingExamId, setTogglingExamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const { data, mutate } = useSWR<TeacherDashboardData>(
    "/api/teacher/dashboard",
    apiFetcher,
    { fallbackData: initialData }
  );

  const dashboard = data ?? initialData;
  const exams = dashboard.exams ?? [];
  const recentActivity = dashboard.recentActivity ?? [];
  const activeExams = dashboard.stats?.activeExams ?? 0;
  const totalStudents = dashboard.stats?.totalStudents ?? 0;
  const avgScore = dashboard.stats?.avgScore ?? 0;

  async function handleLogout() {
    await signOut({
      callbackUrl: "/login",
    });
  }

  async function handleToggleExamStatus(exam: TeacherExamDto) {
    try {
      setActionError("");
      setTogglingExamId(exam.id);

      const nextStatus: TeacherExamDto["status"] =
        exam.status === "PUBLISHED" ? "CLOSED" : "PUBLISHED";

      await mutate(
        async (current) => {
          const response = await fetch(
            `/api/teacher/exam/${exam.id}/status`,
            {
              method: "PATCH",
            }
          );

          const payload = await response.json().catch(() => null);
          if (!response.ok) {
            throw new Error(
              payload?.error || "Failed to update exam status"
            );
          }

          if (!current) return initialData;

          const updatedExams = current.exams.map((item) =>
            item.id === exam.id ? { ...item, status: nextStatus } : item
          );

          return {
            ...current,
            stats: {
              ...current.stats,
              activeExams: updatedExams.filter(
                (item) => item.status === "PUBLISHED"
              ).length,
            },
            exams: updatedExams,
          };
        },
        {
          optimisticData: {
            ...dashboard,
            stats: {
              ...dashboard.stats,
              activeExams: dashboard.exams.filter((item) =>
                item.id === exam.id
                  ? nextStatus === "PUBLISHED"
                  : item.status === "PUBLISHED"
              ).length,
            },
            exams: dashboard.exams.map((item) =>
              item.id === exam.id ? { ...item, status: nextStatus } : item
            ),
          },
          rollbackOnError: true,
          revalidate: false,
        }
      );
      addToast({
        type: "success",
        message: `Exam ${
          nextStatus === "PUBLISHED" ? "published" : "closed"
        }`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to update exam status";
      setActionError(message);
      addToast({ type: "error", message });
    } finally {
      setTogglingExamId(null);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-card shadow-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary text-primary-foreground p-2 rounded-lg">
                <BookOpen className="w-6 h-6" />
              </div>

              <div>
                <h1 className="text-xl font-semibold">EduAssist</h1>

                <p className="text-sm text-muted-foreground">
                  {dashboard.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/teacher/exam/access"
                className="flex items-center gap-2 px-4 py-2 text-muted-foreground hover:text-foreground transition-colors"
              >
                <UserCheck className="w-4 h-4" />
                <span>Manage Students</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2 px-4 py-2 text-muted-foreground hover:text-foreground transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {actionError && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError("")}
              className="ml-4 font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Welcome */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold mb-2">
            Welcome back, {dashboard.teacherName}!
          </h2>

          <p className="text-muted-foreground">
            Manage your exams and track student performance
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-card rounded-xl p-6 shadow-sm border">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium">Active Exams</h3>

              <FileText className="w-5 h-5 text-blue-500" />
            </div>

            <p className="text-3xl font-bold">{activeExams}</p>

            <p className="text-sm text-muted-foreground">Published</p>
          </div>

          <div className="bg-card rounded-xl p-6 shadow-sm border">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium">Total Students</h3>

              <Users className="w-5 h-5 text-amber-500" />
            </div>

            <p className="text-3xl font-bold">{totalStudents}</p>

            <p className="text-sm text-muted-foreground">Unique enrolled</p>
          </div>

          <div className="bg-card rounded-xl p-6 shadow-sm border">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium">Average Score</h3>

              <Trophy className="w-5 h-5 text-green-500" />
            </div>

            <p className="text-3xl font-bold">{avgScore}%</p>

            <p className="text-sm text-muted-foreground">Class average</p>
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Exams */}
          <div className="bg-card rounded-xl p-6 shadow-sm border">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">My Exams</h3>

              <Link
                href="/teacher/exam/create"
                className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm hover:opacity-90 transition-opacity"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Create Exam</span>
              </Link>
            </div>

            {exams.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                No exams created yet
              </div>
            ) : (
              <div className="space-y-3">
                {exams.map((exam) => (
                  <div
                    key={exam.id}
                    className="p-4 rounded-lg border flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="font-medium truncate">{exam.title}</h4>

                        <span
                          className={`text-xs px-2 py-0.5 rounded font-medium ${getStatusBadge(
                            exam.status
                          )}`}
                        >
                          {formatStatus(exam.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Users className="w-4 h-4" />
                          <span>{exam.students} students</span>
                        </div>

                        {exam.availableAt && (
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            <span>
                              {new Date(exam.availableAt).toLocaleDateString(
                                "en-US",
                                {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                }
                              )}
                            </span>
                          </div>
                        )}

                        {exam.availableAt && (
                          <div className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            <span>
                              {new Date(exam.availableAt).toLocaleTimeString(
                                [],
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={togglingExamId === exam.id}
                      onClick={() => void handleToggleExamStatus(exam)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50 ${
                        exam.status === "PUBLISHED"
                          ? "border-gray-300 text-gray-700 hover:bg-gray-100"
                          : "bg-green-600 text-white border-green-600 hover:bg-green-700"
                      }`}
                    >
                      {togglingExamId === exam.id
                        ? "Updating..."
                        : exam.status === "PUBLISHED"
                        ? "Close"
                        : "Publish"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="bg-card rounded-xl p-6 shadow-sm border">
            <h3 className="mb-4 font-semibold">Recent Activity</h3>

            {recentActivity.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                No student activity yet
              </div>
            ) : (
              <div className="space-y-3">
                {recentActivity.map((item) => (
                  <div key={item.id} className="p-4 rounded-lg border">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="font-medium text-sm">
                        {item.studentName} • {item.examTitle}
                      </p>

                      <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground capitalize">
                        {item.status}
                        {item.score !== null ? ` (${item.score}%)` : ""}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {new Date(item.timestamp).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
