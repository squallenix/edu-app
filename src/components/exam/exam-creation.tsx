"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSWRConfig } from "swr";
import {
  ChevronLeft,
  Plus,
  Trash2,
  Save,
  BookOpen,
  Calendar,
  Clock,
  RotateCcw,
} from "lucide-react";

import {
  useExamDraftStore,
  type ExamBuilderRole,
} from "@/stores/exam-draft-store";
import { useUiStore } from "@/stores/ui-store";
import type { ExamData } from "@/types/exam";

interface ExamCreationProps {
  role: ExamBuilderRole;
}

export default function ExamCreation({ role }: ExamCreationProps) {
  const router = useRouter();
  const { mutate } = useSWRConfig();

  const draft = useExamDraftStore((state) => state.drafts[role]);
  const setDraftField = useExamDraftStore((state) => state.setDraftField);
  const addQuestion = useExamDraftStore((state) => state.addQuestion);
  const removeQuestion = useExamDraftStore((state) => state.removeQuestion);
  const updateQuestion = useExamDraftStore((state) => state.updateQuestion);
  const updateOption = useExamDraftStore((state) => state.updateOption);
  const resetDraft = useExamDraftStore((state) => state.resetDraft);
  const addToast = useUiStore((state) => state.addToast);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    void useExamDraftStore.persist.rehydrate();
  }, []);

  const handleSave = async () => {
    if (isSubmitting) return;

    if (!draft.title.trim()) {
      setErrorMessage("Please enter an exam title");
      return;
    }

    if (!Number.isFinite(draft.duration) || draft.duration <= 0) {
      setErrorMessage("Please enter a valid positive exam duration");
      return;
    }

    if (!draft.availableDate || !draft.availableTime) {
      setErrorMessage("Please choose when students can take this exam");
      return;
    }

    if (
      draft.questions.some(
        (q) => !q.question.trim() || q.options.some((opt) => !opt.trim())
      )
    ) {
      setErrorMessage("Please complete all questions and options");
      return;
    }

    const examData: ExamData = {
      title: draft.title.trim(),
      duration: Math.floor(draft.duration),
      availableDate: draft.availableDate,
      availableTime: draft.availableTime,
      questions: draft.questions,
    };

    try {
      setIsSubmitting(true);
      setErrorMessage("");

      const response = await fetch("/api/exams", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(examData),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || "Failed to create exam");
      }

      resetDraft(role);
      await mutate(
        role === "teacher" ? "/api/teacher/dashboard" : "/api/admin/dashboard"
      );
      void mutate("/api/exams");
      addToast({
        type: "success",
        message: "Exam created successfully",
      });
      router.push(`/${role}/dashboard`);
      router.refresh();
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error ? error.message : "Failed to create exam";
      setErrorMessage(message);
      addToast({
        type: "error",
        message,
      });
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-5xl mx-auto py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="w-5 h-5" />
            Back
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                resetDraft(role);
                setErrorMessage("");
                addToast({
                  type: "info",
                  message: "Exam draft cleared",
                });
              }}
              className="flex items-center gap-2 px-4 py-3 border bg-white text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Draft
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSave()}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            >
              <Save className="w-5 h-5" />
              {isSubmitting ? "Saving..." : "Save Exam"}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {/* Exam Info */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-blue-600 text-white p-3 rounded-xl">
              <BookOpen className="w-8 h-8" />
            </div>

            <div>
              <h1 className="text-2xl font-bold">Create New Exam</h1>

              <p className="text-gray-500">
                Add questions and configure the exam (auto-saved as draft)
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <label className="space-y-2">
              <span className="text-sm font-medium text-gray-700">
                Exam title
              </span>

              <input
                value={draft.title}
                onChange={(e) =>
                  setDraftField(role, "title", e.target.value)
                }
                placeholder="Exam Title"
                className="w-full border rounded-lg p-3"
              />
            </label>

            <label className="space-y-2">
              <span className="text-sm font-medium text-gray-700">
                Exam time limit (minutes)
              </span>

              <input
                type="number"
                value={draft.duration}
                onChange={(e) =>
                  setDraftField(role, "duration", Number(e.target.value))
                }
                min={1}
                aria-label="Duration in minutes"
                placeholder="Duration in minutes"
                className="w-full border rounded-lg p-3"
              />
            </label>
          </div>

          <div className="grid md:grid-cols-2 gap-4 mt-4">
            <label className="space-y-2">
              <span className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Calendar className="w-4 h-4 text-gray-500" />
                Available date
              </span>

              <input
                type="date"
                value={draft.availableDate}
                onChange={(e) =>
                  setDraftField(role, "availableDate", e.target.value)
                }
                className="w-full border rounded-lg p-3 outline-none"
              />
            </label>

            <label className="space-y-2">
              <span className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Clock className="w-4 h-4 text-gray-500" />
                Available time
              </span>

              <input
                type="time"
                value={draft.availableTime}
                onChange={(e) =>
                  setDraftField(role, "availableTime", e.target.value)
                }
                className="w-full border rounded-lg p-3 outline-none"
              />
            </label>
          </div>

          <div className="mt-4 p-4 bg-gray-50 rounded-lg text-sm text-gray-700">
            <p>Total Questions: {draft.questions.length}</p>
            <p>
              Scoring: 1 point per question ({draft.questions.length} pts total)
            </p>
          </div>
        </div>

        {/* Questions */}
        <div className="space-y-5">
          {draft.questions.map((q, index) => (
            <div key={q.id} className="bg-white rounded-xl p-6 shadow">
              <div className="flex justify-between items-center mb-4">
                <h2 className="font-semibold">Question {index + 1}</h2>

                {draft.questions.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove question ${index + 1}`}
                    onClick={() => removeQuestion(role, q.id)}
                  >
                    <Trash2 className="w-5 h-5 text-red-500" />
                  </button>
                )}
              </div>

              <textarea
                value={q.question}
                onChange={(e) =>
                  updateQuestion(role, q.id, "question", e.target.value)
                }
                placeholder="Question"
                className="w-full border rounded-lg p-3 mb-4"
              />

              {q.options.map((option, optIndex) => (
                <div key={optIndex} className="flex items-center gap-3 mb-3">
                  <input
                    type="radio"
                    name={`question-${q.id}-correct`}
                    aria-label={`Mark option ${optIndex + 1} as correct`}
                    checked={q.correctAnswer === optIndex}
                    onChange={() =>
                      updateQuestion(role, q.id, "correctAnswer", optIndex)
                    }
                  />

                  <input
                    value={option}
                    onChange={(e) =>
                      updateOption(role, q.id, optIndex, e.target.value)
                    }
                    placeholder={`Option ${optIndex + 1}`}
                    className="flex-1 border rounded-lg p-3"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => addQuestion(role)}
          className="mt-6 w-full border-2 border-dashed rounded-xl p-4 flex justify-center items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Add Question
        </button>
      </div>
    </div>
  );
}
