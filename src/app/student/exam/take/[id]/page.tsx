"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import useSWR, { useSWRConfig } from "swr";
import { useParams, useRouter } from "next/navigation";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
} from "lucide-react";

import { apiDataFetcher } from "@/lib/fetcher";
import { useExamSessionStore } from "@/stores/exam-session-store";
import { useUiStore } from "@/stores/ui-store";

interface Question {
  id: number;
  question: string;
  options: string[];
}

interface Exam {
  _id: string;
  title: string;
  duration: number; // minutes
  availableAt: string;
  canTake: boolean;
  alreadyCompleted?: boolean;
  completedAttemptId?: string | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  questions: Question[];
}

const EMPTY_ANSWERS: Record<number, string> = {};

export default function ExamTakingPage() {
  const router = useRouter();
  const params = useParams();
  const { mutate } = useSWRConfig();

  const examId = params.id as string;

  const attempt = useExamSessionStore((state) => state.attempts[examId]);
  const initAttempt = useExamSessionStore((state) => state.initAttempt);
  const syncStartedAt = useExamSessionStore((state) => state.syncStartedAt);
  const setAnswer = useExamSessionStore((state) => state.setAnswer);
  const setCurrentQuestion = useExamSessionStore(
    (state) => state.setCurrentQuestion
  );
  const clearAttempt = useExamSessionStore((state) => state.clearAttempt);
  const addToast = useUiStore((state) => state.addToast);

  const answers = attempt?.answers ?? EMPTY_ANSWERS;
  const rawQuestionIndex = attempt?.currentQuestion ?? 0;

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const submittedRef = useRef(false);

  useEffect(() => {
    void useExamSessionStore.persist.rehydrate();
  }, []);

  const { data: exam, error, isLoading } = useSWR<Exam>(
    examId ? `/api/exams/${examId}` : null,
    apiDataFetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  );

  const handleSubmit = useCallback(async () => {
    if (submittedRef.current) {
      return;
    }

    submittedRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    setShowSubmitConfirm(false);

    const latestAnswers =
      useExamSessionStore.getState().attempts[examId]?.answers ??
      EMPTY_ANSWERS;

    try {
      const res = await fetch(`/api/exams/${examId}/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          answers: latestAnswers,
        }),
      });

      const result = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(result?.error || "Failed to submit exam");
      }

      clearAttempt(examId);
      void mutate(`/api/exams/${examId}`);
      void mutate("/api/exams");
      void mutate("/api/student/dashboard");
      addToast({
        type: "success",
        message: "Exam submitted successfully",
      });
      router.push(`/student/exam/result/${result.attemptId}`);
    } catch (err) {
      submittedRef.current = false;
      setIsSubmitting(false);
      const message =
        err instanceof Error ? err.message : "Failed to submit exam";
      setSubmitError(message);
      addToast({
        type: "error",
        message,
      });
      console.error(err);
    }
  }, [addToast, clearAttempt, examId, mutate, router]);

  const canRunTimer = Boolean(
    exam?.canTake &&
      !exam.alreadyCompleted &&
      exam.questions.length > 0 &&
      exam.duration > 0
  );

  const totalSeconds = exam ? exam.duration * 60 : 0;
  const timeLeft = Math.max(0, totalSeconds - elapsedSeconds);

  const handleSubmitRef = useRef(handleSubmit);
  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  useEffect(() => {
    if (!canRunTimer) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function startExamClock() {
      let effectiveStartedAtMs: number;

      try {
        const res = await fetch(`/api/exams/${examId}/start`, {
          method: "POST",
        });

        const payload = (await res.json().catch(() => null)) as {
          startedAt?: string;
          serverNow?: string;
          error?: string;
        } | null;

        if (cancelled) return;

        if (!res.ok) {
          if (res.status === 403 || res.status === 409) {
            addToast({
              type: "error",
              message: payload?.error || "Unable to start exam session",
            });
          }
          effectiveStartedAtMs = initAttempt(examId);
        } else if (payload?.startedAt && payload?.serverNow) {
          const clockSkewMs = Date.parse(payload.serverNow) - Date.now();
          effectiveStartedAtMs = Date.parse(payload.startedAt) - clockSkewMs;
          syncStartedAt(examId, effectiveStartedAtMs);
        } else {
          effectiveStartedAtMs = initAttempt(examId);
        }
      } catch {
        if (cancelled) return;
        effectiveStartedAtMs = initAttempt(examId);
      }

      if (cancelled) return;

      const updateTick = () => {
        const elapsed = Math.floor(
          (Date.now() - effectiveStartedAtMs) / 1000
        );
        setElapsedSeconds(elapsed);

        if (elapsed >= totalSeconds) {
          if (timer) clearInterval(timer);
          void handleSubmitRef.current();
        }
      };

      updateTick();
      timer = setInterval(updateTick, 1000);
    }

    void startExamClock();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [addToast, canRunTimer, examId, initAttempt, syncStartedAt, totalSeconds]);

  const currentQuestion =
    exam && exam.questions.length > 0
      ? Math.min(rawQuestionIndex, exam.questions.length - 1)
      : 0;

  const handleAnswerSelect = (answer: string) => {
    if (!exam || exam.questions.length === 0) return;

    const questionId = exam.questions[currentQuestion].id;
    setAnswer(examId, questionId, answer);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">Loading exam...</div>
    );
  }

  if (error || !exam) {
    return (
      <div className="flex justify-center py-12 text-red-600">
        Failed to load exam
      </div>
    );
  }

  if (exam.alreadyCompleted) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
        <p className="text-lg font-medium">
          You have already submitted this exam.
        </p>
        {exam.completedAttemptId && (
          <button
            type="button"
            onClick={() =>
              router.push(`/student/exam/result/${exam.completedAttemptId}`)
            }
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg"
          >
            View Result
          </button>
        )}
      </div>
    );
  }

  if (!exam.canTake) {
    const availableAt = new Date(exam.availableAt);

    return (
      <div className="flex justify-center py-12 text-amber-700">
        This exam opens on {availableAt.toLocaleDateString()} at{" "}
        {availableAt.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}
        .
      </div>
    );
  }

  if (exam.questions.length === 0) {
    return (
      <div className="flex justify-center py-12 text-muted-foreground">
        This exam has no questions yet.
      </div>
    );
  }

  const question = exam.questions[currentQuestion];
  const currentAnswer = answers[question.id];
  const answeredCount = Object.keys(answers).length;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto py-4">
        {submitError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{submitError}</span>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              className="ml-4 font-medium underline"
            >
              Retry Submit
            </button>
          </div>
        )}

        {/* Header */}
        <div className="bg-card rounded-xl shadow-sm p-4 mb-4 border border-border">
          <div className="flex items-center justify-between">
            <div>
              <h2>{exam.title}</h2>

              <p className="text-sm text-muted-foreground">
                Question {currentQuestion + 1} of {exam.questions.length}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-center">
                <p className="text-sm text-muted-foreground mb-1">
                  Answered
                </p>

                <p className="text-lg">
                  {answeredCount}/{exam.questions.length}
                </p>
              </div>

              <div
                className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
                  timeLeft < 300
                    ? "bg-red-100 text-red-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                <Clock className="w-5 h-5" />

                <span className="text-xl tabular-nums">
                  {String(minutes).padStart(2, "0")}:
                  {String(seconds).padStart(2, "0")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Question */}
        <div className="bg-card rounded-xl shadow-lg p-8 mb-4 border border-border">
          <div className="mb-6">
            <div className="text-sm text-muted-foreground mb-2">
              Question {currentQuestion + 1}
            </div>

            <h3 className="text-xl">{question.question}</h3>
          </div>

          <div className="space-y-3">
            {question.options.map((option, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleAnswerSelect(option)}
                className={`w-full text-left p-4 rounded-lg border-2 transition-all ${
                  currentAnswer === option
                    ? "border-primary bg-primary/5"
                    : "border-border bg-accent/30 hover:border-primary/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                      currentAnswer === option
                        ? "border-primary bg-primary"
                        : "border-border"
                    }`}
                  >
                    {currentAnswer === option && (
                      <div className="w-2 h-2 bg-primary-foreground rounded-full" />
                    )}
                  </div>

                  <span>{option}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() =>
              setCurrentQuestion(examId, Math.max(0, currentQuestion - 1))
            }
            disabled={currentQuestion === 0}
            className="flex items-center gap-2 px-6 py-3 bg-card border border-border rounded-lg hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
            Previous
          </button>

          {currentQuestion === exam.questions.length - 1 ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowSubmitConfirm(true)}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              <CheckCircle className="w-5 h-5" />
              {isSubmitting ? "Submitting..." : "Submit Exam"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentQuestion(examId, currentQuestion + 1)}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity"
            >
              Next
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigator */}
        <div className="bg-card rounded-xl shadow-sm p-6 mt-4 border border-border">
          <h4 className="mb-4">Question Navigator</h4>

          <div className="grid grid-cols-10 gap-2">
            {exam.questions.map((q, index) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentQuestion(examId, index)}
                className={`aspect-square rounded-lg border-2 transition-all ${
                  currentQuestion === index
                    ? "border-primary bg-primary text-primary-foreground"
                    : answers[q.id]
                    ? "border-green-500 bg-green-50 text-green-700"
                    : "border-border bg-accent/30 hover:border-primary/50"
                }`}
              >
                {index + 1}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showSubmitConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-card rounded-xl shadow-2xl p-8 max-w-md w-full border border-border">
            <h3 className="mb-4">Submit Exam?</h3>

            <p className="text-muted-foreground mb-6">
              You have answered {answeredCount} out of {exam.questions.length}{" "}
              questions.
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowSubmitConfirm(false)}
                className="flex-1 px-4 py-3 bg-accent text-accent-foreground rounded-lg disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleSubmit()}
                className="flex-1 px-4 py-3 bg-primary text-primary-foreground rounded-lg disabled:opacity-50"
              >
                {isSubmitting ? "Submitting..." : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
