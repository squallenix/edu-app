import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useExamDraftStore } from "@/stores/exam-draft-store";
import { useExamSessionStore } from "@/stores/exam-session-store";
import { useUiStore } from "@/stores/ui-store";

describe("useExamSessionStore", () => {
  beforeEach(() => {
    useExamSessionStore.setState({ attempts: {} });
  });

  it("preserves startedAtMs across repeated initAttempt calls", () => {
    const first = useExamSessionStore.getState().initAttempt("exam-1");
    const second = useExamSessionStore.getState().initAttempt("exam-1");

    expect(second).toBe(first);
    expect(useExamSessionStore.getState().attempts["exam-1"].startedAtMs).toBe(
      first
    );
  });

  it("isolates answers and currentQuestion per exam and clears cleanly", () => {
    const store = useExamSessionStore.getState();
    store.setAnswer("exam-1", 1, "Paris");
    store.setCurrentQuestion("exam-1", 2);
    store.setAnswer("exam-2", 1, "Queue");

    expect(useExamSessionStore.getState().attempts["exam-1"].answers).toEqual({
      1: "Paris",
    });
    expect(
      useExamSessionStore.getState().attempts["exam-1"].currentQuestion
    ).toBe(2);
    expect(useExamSessionStore.getState().attempts["exam-2"].answers).toEqual({
      1: "Queue",
    });

    store.clearAttempt("exam-1");
    expect(useExamSessionStore.getState().attempts["exam-1"]).toBeUndefined();
    expect(useExamSessionStore.getState().attempts["exam-2"]).toBeDefined();
  });

  it("syncStartedAt updates timer anchor without clearing existing answers", () => {
    const store = useExamSessionStore.getState();
    store.setAnswer("exam-1", 1, "Paris");
    store.syncStartedAt("exam-1", 123456789);

    const attempt = useExamSessionStore.getState().attempts["exam-1"];
    expect(attempt.startedAtMs).toBe(123456789);
    expect(attempt.answers).toEqual({ 1: "Paris" });
  });
});

describe("useExamDraftStore", () => {
  beforeEach(() => {
    useExamDraftStore.getState().resetDraft("teacher");
    useExamDraftStore.getState().resetDraft("admin");
  });

  it("maintains monotonic question IDs after deleting questions", () => {
    const store = useExamDraftStore.getState();
    store.addQuestion("teacher");
    store.addQuestion("teacher");
    store.removeQuestion("teacher", 2);
    store.addQuestion("teacher");

    const ids = useExamDraftStore
      .getState()
      .drafts.teacher.questions.map((q) => q.id);

    expect(ids).toEqual([1, 3, 4]);
    expect(new Set(ids).size).toBe(3);
  });

  it("never removes the last remaining question and isolates roles", () => {
    const store = useExamDraftStore.getState();
    store.setDraftField("admin", "title", "Admin Exam");
    store.removeQuestion("teacher", 1);

    expect(useExamDraftStore.getState().drafts.teacher.questions).toHaveLength(
      1
    );
    expect(useExamDraftStore.getState().drafts.teacher.title).toBe("");
    expect(useExamDraftStore.getState().drafts.admin.title).toBe("Admin Exam");

    store.resetDraft("admin");
    expect(useExamDraftStore.getState().drafts.admin.title).toBe("");
  });
});

describe("useUiStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUiStore.getState().clearToasts();
  });

  afterEach(() => {
    useUiStore.getState().clearToasts();
    vi.useRealTimers();
  });

  it("caps visible toasts, dismisses manually, and auto-dismisses", () => {
    const store = useUiStore.getState();

    for (let i = 1; i <= 7; i++) {
      store.addToast({
        type: "info",
        message: `Notice ${i}`,
        durationMs: 0,
      });
    }

    const visible = useUiStore.getState().toasts;
    expect(visible).toHaveLength(5);
    expect(visible[0].message).toBe("Notice 3");

    store.dismissToast(visible[0].id);
    expect(useUiStore.getState().toasts).toHaveLength(4);

    store.addToast({
      type: "success",
      message: "Auto dismiss",
      durationMs: 2000,
    });
    expect(useUiStore.getState().toasts).toHaveLength(5);

    vi.advanceTimersByTime(2000);
    expect(
      useUiStore
        .getState()
        .toasts.some((t) => t.message === "Auto dismiss")
    ).toBe(false);
  });
});
