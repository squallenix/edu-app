import { create } from "zustand";
import { persist } from "zustand/middleware";

import { createSafeJSONStorage } from "@/stores/storage";
import type { Question } from "@/types/exam";

export type ExamBuilderRole = "admin" | "teacher";

export interface ExamBuilderDraft {
  title: string;
  duration: number;
  availableDate: string;
  availableTime: string;
  questions: Question[];
  nextQuestionId: number;
}

export function createEmptyExamDraft(): ExamBuilderDraft {
  return {
    title: "",
    duration: 30,
    availableDate: "",
    availableTime: "",
    questions: [
      {
        id: 1,
        question: "",
        options: ["", "", "", ""],
        correctAnswer: 0,
      },
    ],
    nextQuestionId: 2,
  };
}

type DraftScalarField =
  | "title"
  | "duration"
  | "availableDate"
  | "availableTime";

interface ExamDraftState {
  drafts: Record<ExamBuilderRole, ExamBuilderDraft>;
  setDraftField: <Field extends DraftScalarField>(
    role: ExamBuilderRole,
    field: Field,
    value: ExamBuilderDraft[Field]
  ) => void;
  addQuestion: (role: ExamBuilderRole) => void;
  removeQuestion: (role: ExamBuilderRole, id: number) => void;
  updateQuestion: <Field extends keyof Question>(
    role: ExamBuilderRole,
    id: number,
    field: Field,
    value: Question[Field]
  ) => void;
  updateOption: (
    role: ExamBuilderRole,
    questionId: number,
    optionIndex: number,
    value: string
  ) => void;
  resetDraft: (role: ExamBuilderRole) => void;
}

function updateRoleDraft(
  state: ExamDraftState,
  role: ExamBuilderRole,
  updater: (draft: ExamBuilderDraft) => ExamBuilderDraft
) {
  const current = state.drafts[role] ?? createEmptyExamDraft();
  return {
    drafts: {
      ...state.drafts,
      [role]: updater(current),
    },
  };
}

export const useExamDraftStore = create<ExamDraftState>()(
  persist(
    (set) => ({
      drafts: {
        admin: createEmptyExamDraft(),
        teacher: createEmptyExamDraft(),
      },

      setDraftField: (role, field, value) => {
        set((state) =>
          updateRoleDraft(state, role, (draft) => ({
            ...draft,
            [field]: value,
          }))
        );
      },

      addQuestion: (role) => {
        set((state) =>
          updateRoleDraft(state, role, (draft) => ({
            ...draft,
            questions: [
              ...draft.questions,
              {
                id: draft.nextQuestionId,
                question: "",
                options: ["", "", "", ""],
                correctAnswer: 0,
              },
            ],
            nextQuestionId: draft.nextQuestionId + 1,
          }))
        );
      },

      removeQuestion: (role, id) => {
        set((state) =>
          updateRoleDraft(state, role, (draft) => {
            if (draft.questions.length <= 1) {
              return draft;
            }

            return {
              ...draft,
              questions: draft.questions.filter((q) => q.id !== id),
            };
          })
        );
      },

      updateQuestion: (role, id, field, value) => {
        set((state) =>
          updateRoleDraft(state, role, (draft) => ({
            ...draft,
            questions: draft.questions.map((q) =>
              q.id === id ? { ...q, [field]: value } : q
            ),
          }))
        );
      },

      updateOption: (role, questionId, optionIndex, value) => {
        set((state) =>
          updateRoleDraft(state, role, (draft) => ({
            ...draft,
            questions: draft.questions.map((q) => {
              if (q.id !== questionId) return q;

              const options = [...q.options];
              options[optionIndex] = value;

              return {
                ...q,
                options,
              };
            }),
          }))
        );
      },

      resetDraft: (role) => {
        set((state) => ({
          drafts: {
            ...state.drafts,
            [role]: createEmptyExamDraft(),
          },
        }));
      },
    }),
    {
      name: "eduassist-exam-drafts",
      storage: createSafeJSONStorage("local"),
      skipHydration: true,
    }
  )
);
