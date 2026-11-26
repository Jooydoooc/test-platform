"use client";

import { useId, useState, useTransition } from "react";
import { Button, inputClass } from "@/components/ui";

type SetDueAtFn = (
  testId: string,
  dueAt: string | null,
) => Promise<{ ok: boolean; dueAt?: string | null; error?: string }>;

// An ISO timestamp -> the value a <input type="datetime-local"> expects
// (local wall-clock time, no timezone, no seconds), or "" when there is no
// due date. The inverse (local value -> ISO) is a plain `new Date(value)`,
// which `Date` already interprets in the BROWSER's own timezone — exactly
// what an admin typing a time into this field means.
function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Set/change/clear a test's due date (migration 0039). DISPLAY ONLY — this
// never affects whether a student can submit; it only controls the badge
// they see. Optimistic-but-honest, same convention as PublishToggle in
// /tests/links: the UI doesn't claim a saved state the server didn't
// actually accept, and any RPC refusal (e.g. a stale/non-admin session)
// shows its message instead of silently reverting.
//
// Lives alongside the publish toggle on /tests/links — the page where admins
// actually publish tests — rather than on /admin/tests, so setting a due
// date and flipping publish happen in the same place for the same test.
export function DueDateEditor({
  testId,
  initialDueAt,
  setDueAt,
}: {
  testId: string;
  initialDueAt: string | null;
  setDueAt: SetDueAtFn;
}) {
  const inputId = useId();
  const [saved, setSaved] = useState<string | null>(initialDueAt);
  const [value, setValue] = useState(toLocalInputValue(initialDueAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = value !== toLocalInputValue(saved);

  const save = () => {
    if (!value) return;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      setError("Enter a valid date and time.");
      return;
    }
    setError(null);
    const next = parsed.toISOString();
    startTransition(async () => {
      const result = await setDueAt(testId, next);
      if (!result.ok) {
        setError(result.error ?? "Could not update the due date.");
        return;
      }
      const confirmed = result.dueAt ?? next;
      setSaved(confirmed);
      setValue(toLocalInputValue(confirmed));
    });
  };

  const clear = () => {
    setError(null);
    startTransition(async () => {
      const result = await setDueAt(testId, null);
      if (!result.ok) {
        setError(result.error ?? "Could not update the due date.");
        return;
      }
      setSaved(null);
      setValue("");
    });
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className="whitespace-nowrap text-xs font-medium text-slate-600"
        >
          Due date
        </label>
        <input
          id={inputId}
          type="datetime-local"
          className={`${inputClass} w-auto`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={pending}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={save}
          disabled={pending || !value || !dirty}
          className="px-3 py-1.5 text-xs"
        >
          {pending ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <Button
            type="button"
            variant="ghost"
            onClick={clear}
            disabled={pending}
            className="px-3 py-1.5 text-xs"
          >
            Clear
          </Button>
        )}
      </div>
      <p className="text-right text-[11px] text-slate-500" aria-live="polite">
        {error
          ? error
          : saved
            ? "Students see a due-date badge. Late submissions are still accepted."
            : "No due date set — students see no badge."}
      </p>
    </div>
  );
}
