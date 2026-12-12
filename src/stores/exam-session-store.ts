import { create } from "zustand";
import { persist } from "zustand/middleware";

import { createSafeJSONStorage } from "@/stores/storage";

export interface ExamAttemptDraft {
  answers: Record<number, string>;
  currentQuestion: number;
  startedAtMs: number;
}

interface ExamSessionState {
  attempts: Record<string, ExamAttemptDraft>;
  initAttempt: (examId: string) => number;
  syncStartedAt: (examId: string, startedAtMs: number) => void;
  setAnswer: (examId: string, questionId: number, answer: string) => void;
  setCurrentQuestion: (examId: string, index: number) => void;
  clearAttempt: (examId: string) => void;
}

export const useExamSessionStore = create<ExamSessionState>()(
  persist(
    (set, get) => ({
      attempts: {},

      initAttempt: (examId) => {
        const existing = get().attempts[examId];
        if (existing) {
          return existing.startedAtMs;
        }

        const startedAtMs = Date.now();
        set((state) => {
          if (state.attempts[examId]) {
            return state;
          }

          return {
            attempts: {
              ...state.attempts,
              [examId]: {
                answers: {},
                currentQuestion: 0,
                startedAtMs,
              },
            },
          };
        });

        return startedAtMs;
      },

      syncStartedAt: (examId, startedAtMs) => {
        set((state) => {
          const existing = state.attempts[examId] ?? {
            answers: {},
            currentQuestion: 0,
            startedAtMs,
          };

          return {
            attempts: {
              ...state.attempts,
              [examId]: {
                ...existing,
                startedAtMs,
              },
            },
          };
        });
      },

      setAnswer: (examId, questionId, answer) => {
        set((state) => {
          const existing = state.attempts[examId] ?? {
            answers: {},
            currentQuestion: 0,
            startedAtMs: Date.now(),
          };

          return {
            attempts: {
              ...state.attempts,
              [examId]: {
                ...existing,
                answers: {
                  ...existing.answers,
                  [questionId]: answer,
                },
              },
            },
          };
        });
      },

      setCurrentQuestion: (examId, index) => {
        set((state) => {
          const existing = state.attempts[examId] ?? {
            answers: {},
            currentQuestion: 0,
            startedAtMs: Date.now(),
          };

          return {
            attempts: {
              ...state.attempts,
              [examId]: {
                ...existing,
                currentQuestion: Math.max(0, index),
              },
            },
          };
        });
      },

      clearAttempt: (examId) => {
        set((state) => {
          if (!(examId in state.attempts)) {
            return state;
          }

          const remaining = { ...state.attempts };
          delete remaining[examId];
          return { attempts: remaining };
        });
      },
    }),
    {
      name: "eduassist-exam-sessions",
      storage: createSafeJSONStorage("session"),
      skipHydration: true,
    }
  )
);
