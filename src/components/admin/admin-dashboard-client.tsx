"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  Shield,
  Users,
  FileText,
  BookOpen,
  LogOut,
  Trash2,
  Plus,
} from "lucide-react";

import type {
  AdminDashboardData,
  AdminExamDto,
  AdminMaterialDto,
  AdminUserDto,
} from "@/lib/dashboard-queries";
import { useUiStore } from "@/stores/ui-store";

type Tab = "users" | "exams" | "materials";
type ExamStatus = AdminExamDto["status"];

function getStatusBadgeClass(status: ExamStatus) {
  switch (status) {
    case "PUBLISHED":
      return "bg-green-100 text-green-700";
    case "DRAFT":
      return "bg-amber-100 text-amber-700";
    case "CLOSED":
      return "bg-gray-100 text-gray-700";
  }
}

export default function AdminDashboardClient({
  initialDashboard,
  initialMaterials,
}: {
  initialDashboard: AdminDashboardData;
  initialMaterials: AdminMaterialDto[];
}) {
  const addToast = useUiStore((state) => state.addToast);
  const [activeTab, setActiveTab] = useState<Tab>("users");
  const [errorMessage, setErrorMessage] = useState("");
  const [togglingExamId, setTogglingExamId] = useState<string | null>(null);
  const [users, setUsers] = useState<AdminUserDto[]>(initialDashboard.users);
  const [exams, setExams] = useState<AdminExamDto[]>(initialDashboard.exams);
  const [materials, setMaterials] =
    useState<AdminMaterialDto[]>(initialMaterials);
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [newMaterial, setNewMaterial] = useState({
    title: "",
    subject: "",
    type: "PDF",
    fileUrl: "",
  });

  async function deleteUser(id: string) {
    const confirmed = confirm("Delete this user?");
    if (!confirmed) return;

    try {
      setErrorMessage("");
      const response = await fetch(`/api/admin/users/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Failed to delete user");
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      addToast({ type: "success", message: "User deleted" });
    } catch {
      setErrorMessage("Failed to delete user");
      addToast({ type: "error", message: "Failed to delete user" });
    }
  }

  async function deleteExam(id: string) {
    const confirmed = confirm("Delete this exam?");
    if (!confirmed) return;

    try {
      setErrorMessage("");
      const response = await fetch(`/api/admin/exams/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Failed to delete exam");
      }
      setExams((prev) => prev.filter((e) => e.id !== id));
      addToast({ type: "success", message: "Exam deleted" });
    } catch {
      setErrorMessage("Failed to delete exam");
      addToast({ type: "error", message: "Failed to delete exam" });
    }
  }

  async function toggleExamStatus(examId: string) {
    try {
      setErrorMessage("");
      setTogglingExamId(examId);

      const response = await fetch(`/api/admin/exams/${examId}/status`, {
        method: "PATCH",
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.exam?.status) {
        throw new Error(data?.error || "Failed to update exam status");
      }

      setExams((prev) =>
        prev.map((exam) =>
          exam.id === examId
            ? { ...exam, status: data.exam.status as ExamStatus }
            : exam
        )
      );
      addToast({
        type: "success",
        message: `Exam ${
          data.exam.status === "PUBLISHED" ? "published" : "closed"
        }`,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to update exam status";
      setErrorMessage(message);
      addToast({ type: "error", message });
    } finally {
      setTogglingExamId(null);
    }
  }

  async function deleteMaterial(id: string) {
    const confirmed = confirm("Delete this material?");
    if (!confirmed) return;

    try {
      setErrorMessage("");
      const response = await fetch(`/api/admin/materials/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete material");
      }
      setMaterials((prev) => prev.filter((m) => m.id !== id));
      addToast({ type: "success", message: "Material deleted" });
    } catch {
      setErrorMessage("Failed to delete material");
      addToast({ type: "error", message: "Failed to delete material" });
    }
  }

  async function addMaterial() {
    if (!newMaterial.title.trim() || !newMaterial.subject.trim()) {
      setErrorMessage("Please fill title and subject fields");
      return;
    }

    try {
      setErrorMessage("");
      const response = await fetch("/api/admin/materials", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newMaterial),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || "Failed to add material");
      }

      setMaterials((prev) => [payload as AdminMaterialDto, ...prev]);
      setNewMaterial({
        title: "",
        subject: "",
        type: "PDF",
        fileUrl: "",
      });
      setShowAddMaterial(false);
      addToast({ type: "success", message: "Study material added" });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to add material";
      setErrorMessage(message);
      addToast({ type: "error", message });
    }
  }

  const studentCount = users.filter((u) => u.role === "student").length;
  const teacherCount = users.filter((u) => u.role === "teacher").length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex justify-between items-center">
            <div className="flex gap-3 items-center">
              <div className="bg-purple-600 text-white p-2 rounded-lg">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-semibold text-xl">Admin Dashboard</h1>

                <p className="text-sm text-muted-foreground">
                  System Administration
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                signOut({
                  callbackUrl: "/login",
                })
              }
              className="flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage("")}
              className="ml-4 font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid md:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Users"
            value={users.length}
            icon={<Users className="w-5 h-5" />}
          />
          <StatCard
            title="Students"
            value={studentCount}
            icon={<BookOpen className="w-5 h-5" />}
          />
          <StatCard
            title="Teachers"
            value={teacherCount}
            icon={<Users className="w-5 h-5" />}
          />
          <StatCard
            title="Exams"
            value={exams.length}
            icon={<FileText className="w-5 h-5" />}
          />
        </div>

        <div className="bg-white rounded-xl border shadow-sm">
          <div className="flex border-b">
            <TabButton
              active={activeTab === "users"}
              onClick={() => setActiveTab("users")}
              label="Users"
            />
            <TabButton
              active={activeTab === "exams"}
              onClick={() => setActiveTab("exams")}
              label="Exams"
            />
            <TabButton
              active={activeTab === "materials"}
              onClick={() => setActiveTab("materials")}
              label="Materials"
            />
          </div>

          <div className="p-6">
            {activeTab === "users" && (
              <div className="space-y-3">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="border rounded-lg p-4 flex justify-between items-center"
                  >
                    <div>
                      <h4 className="font-medium">{user.name}</h4>

                      <p>{user.email}</p>

                      <p className="capitalize text-sm">{user.role}</p>

                      <p className="text-xs text-gray-500 mt-1">
                        Joined:{" "}
                        {new Date(user.joinDate).toLocaleDateString()}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Delete ${user.name}`}
                      onClick={() => deleteUser(user.id)}
                    >
                      <Trash2 className="w-5 h-5 text-red-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "exams" && (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-semibold text-lg">Manage Exams</h3>

                  <Link
                    href="/admin/exam/create"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Create Exam
                  </Link>
                </div>

                <div className="space-y-3">
                  {exams.map((exam) => (
                    <div
                      key={exam.id}
                      className="border rounded-lg p-4 flex justify-between items-center gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{exam.title}</h4>
                          <span
                            className={`text-xs px-2 py-0.5 rounded font-medium ${getStatusBadgeClass(
                              exam.status
                            )}`}
                          >
                            {exam.status}
                          </span>
                        </div>

                        <p>
                          {exam.creatorName} • {exam.questionCount} questions
                        </p>

                        <p className="text-sm">
                          Due: {new Date(exam.dueDate).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={togglingExamId === exam.id}
                          onClick={() => toggleExamStatus(exam.id)}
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

                        <button
                          type="button"
                          aria-label={`Delete ${exam.title}`}
                          onClick={() => deleteExam(exam.id)}
                        >
                          <Trash2 className="w-5 h-5 text-red-500" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeTab === "materials" && (
              <>
                <div className="flex justify-between mb-4">
                  <h3 className="font-semibold">Study Materials</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddMaterial(true)}
                    className="bg-black text-white rounded-lg px-4 py-2 flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add Material
                  </button>
                </div>

                {showAddMaterial && (
                  <div className="border rounded-lg p-4 mb-4">
                    <div className="grid md:grid-cols-4 gap-3">
                      <input
                        className="border rounded-lg p-2"
                        placeholder="Title"
                        aria-label="Material title"
                        value={newMaterial.title}
                        onChange={(e) =>
                          setNewMaterial({
                            ...newMaterial,
                            title: e.target.value,
                          })
                        }
                      />
                      <input
                        className="border rounded-lg p-2"
                        placeholder="Subject"
                        aria-label="Material subject"
                        value={newMaterial.subject}
                        onChange={(e) =>
                          setNewMaterial({
                            ...newMaterial,
                            subject: e.target.value,
                          })
                        }
                      />
                      <select
                        className="border rounded-lg p-2"
                        aria-label="Material type"
                        value={newMaterial.type}
                        onChange={(e) =>
                          setNewMaterial({
                            ...newMaterial,
                            type: e.target.value,
                          })
                        }
                      >
                        <option>PDF</option>
                        <option>Video</option>
                        <option>Document</option>
                        <option>Link</option>
                      </select>
                      <input
                        className="border rounded-lg p-2"
                        placeholder="File URL (https://...)"
                        aria-label="Material file URL"
                        value={newMaterial.fileUrl}
                        onChange={(e) =>
                          setNewMaterial({
                            ...newMaterial,
                            fileUrl: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        type="button"
                        onClick={addMaterial}
                        className="bg-black text-white px-4 py-2 rounded-lg"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddMaterial(false)}
                        className="border px-4 py-2 rounded-lg"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {materials.map((material) => (
                    <div
                      key={material.id}
                      className="border rounded-lg p-4 flex justify-between items-center"
                    >
                      <div>
                        <h4 className="font-medium">{material.title}</h4>

                        <p>
                          {material.subject} • {material.type}
                        </p>

                        <p className="text-xs text-gray-500 mt-1">
                          Uploaded:{" "}
                          {new Date(material.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${material.title}`}
                        onClick={() => deleteMaterial(material.id)}
                      >
                        <Trash2 className="w-5 h-5 text-red-500" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border shadow-sm p-6">
      <div className="flex justify-between mb-2">
        <h3>{title}</h3>
        {icon}
      </div>

      <p className="text-3xl font-bold">{value}</p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 py-4 ${
        active ? "border-b-2 border-blue-600 font-medium" : ""
      }`}
    >
      {label}
    </button>
  );
}
