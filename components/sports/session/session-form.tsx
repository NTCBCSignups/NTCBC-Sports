"use client";

import { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import { RouteLink as Link } from "@/components/sports/route-navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { feedback, toastClasses } from "@/lib/styles";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExternalLink, Pencil } from "lucide-react";
import { DatePicker, DateTimePicker, TimePicker } from "@/components/shared/date-time-pickers";
import { FormDialog } from "@/components/shared/form-dialog";
import { FacilitatorSelect } from "./facilitator-select";
import { createSession, updateSession } from "@/lib/actions/sessions";
import { parseSessionInput, STALE_SESSION_EDIT } from "@/lib/actions/session-validation";
import { isCompleteDateTime, joinDateTime } from "@/lib/date-time-input";
import { getSessionPath } from "@/lib/session-route";
import { useConfigurator } from "@/components/shared/configurator";
import type { SportSession } from "@/lib/supabase/types";

interface SessionTypeOption {
  value: string;
  label: string;
}
type EditableSession = Pick<SportSession, Exclude<keyof SessionFormState, "revision"> | "id"> & {
  revision?: number;
};

function editBlockReason(session: EditableSession | undefined, revision: number | undefined) {
  if (!session) return;
  if (!session.revision)
    return "This session has no revision. Apply the session revision migration, then reload before saving.";
  if (revision !== session.revision) return STALE_SESSION_EDIT;
}

interface SessionFormProps {
  sport: string;
  sessionTabs: SessionTypeOption[];
  session?: EditableSession;
  sportUsers?: { id: string; name: string; isTeamMember: boolean }[];
  onSuccess?: () => void;
  formRef?: RefObject<HTMLFormElement | null>;
  onPendingChange?: (pending: boolean) => void;
}

export interface SessionFormState {
  // Keep the original revision with the editable values, including restored drafts.
  revision?: number;
  session_type: string;
  title: string;
  date: string;
  time_start: string;
  time_end: string;
  location_name: string;
  location_address: string;
  location_maps_link: string;
  player_cap: string;
  signup_open: string;
  signup_close: string;
  notes: string;
  facilitator_id: string;
}

/** A complete local "YYYY-MM-DDTHH:mm" as an ISO instant; "" if any part is missing. */
function toIsoOrEmpty(localDateTime: string): string {
  return isCompleteDateTime(localDateTime) ? new Date(localDateTime).toISOString() : "";
}

/** Convert an ISO datetime string to a local date-time value (YYYY-MM-DDTHH:mm). */
function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function QuickFillButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="link"
      size="xs"
      className="h-auto p-0 font-normal text-muted-foreground underline underline-offset-2 hover:text-foreground"
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

export function sessionToFormState(
  session: EditableSession | undefined,
  defaultSessionType: string,
): SessionFormState {
  return {
    revision: session?.revision,
    session_type: session?.session_type ?? defaultSessionType,
    title: session?.title ?? "",
    date: session?.date ?? "",
    time_start: session?.time_start ?? "",
    time_end: session?.time_end ?? "",
    location_name: session?.location_name ?? "",
    location_address: session?.location_address ?? "",
    location_maps_link: session?.location_maps_link ?? "",
    player_cap: session?.player_cap != null ? String(session.player_cap) : "",
    signup_open: session?.signup_open ? toDatetimeLocal(session.signup_open) : "",
    signup_close: session?.signup_close ? toDatetimeLocal(session.signup_close) : "",
    notes: session?.notes ?? "",
    facilitator_id: session?.facilitator_id ?? "",
  };
}

/** Sign-ups close when the session ends. Empty until both parts are known. */
function defaultSignupClose({ date, time_end }: Pick<SessionFormState, "date" | "time_end">) {
  return date && time_end ? joinDateTime(date, time_end.slice(0, 5)) : "";
}

/**
 * Sign-ups close at the end of the session date: the "End of day" shortcut.
 * Before a date is chosen this is the time alone, and the date joins it later.
 */
function endOfDayClose(date: string) {
  return joinDateTime(date, "23:59");
}

/** Sign-ups open a week before they close. Empty while the close time is incomplete. */
function defaultSignupOpen(signupClose: string) {
  if (!isCompleteDateTime(signupClose)) return "";
  const open = new Date(signupClose);
  open.setDate(open.getDate() - 7);
  return toDatetimeLocal(open.toISOString());
}

export default function SessionForm({
  sport,
  sessionTabs,
  session,
  sportUsers,
  onSuccess,
  formRef: externalFormRef,
  onPendingChange,
}: SessionFormProps) {
  const isEdit = !!session;
  const { draft, updateDraft, save, discard } = useConfigurator<SessionFormState>();
  const internalFormRef = useRef<HTMLFormElement>(null);
  const formRef = externalFormRef ?? internalFormRef;
  const [pending, setPendingRaw] = useState(false);
  const setPending = useCallback(
    (v: boolean) => {
      setPendingRaw(v);
      onPendingChange?.(v);
    },
    [onPendingChange],
  );
  const [error, setError] = useState<string | null>(null);
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null);
  const staleDraft = editBlockReason(session, draft.revision);

  const setField = (field: keyof SessionFormState, value: string) =>
    updateDraft((prev) => {
      const next = { ...prev, [field]: value };
      // A close set with "End of day" belongs to the session date, so it moves
      // with it. This is also how it gets its date when the shortcut was used
      // before one was chosen.
      if (field === "date" && !isEdit && prev.signup_close === endOfDayClose(prev.date)) {
        next.signup_close = endOfDayClose(next.date);
      }
      // Sign-ups default to closing when the session ends and opening a week
      // before that. The time picker reports a value as soon as one part is
      // chosen (hour first, then minute and AM/PM), so while creating a session
      // these defaults keep following the date and end time until the admin
      // sets them by hand. An existing session's times are never moved.
      if ((field === "date" || field === "time_end") && next.date && next.time_end) {
        const closeIsDefault =
          !prev.signup_close || (!isEdit && prev.signup_close === defaultSignupClose(prev));
        const openIsDefault =
          !prev.signup_open ||
          (!isEdit && prev.signup_open === defaultSignupOpen(prev.signup_close));
        if (closeIsDefault) next.signup_close = defaultSignupClose(next);
        if (openIsDefault) {
          next.signup_open = defaultSignupOpen(next.signup_close) || prev.signup_open;
        }
      }
      return next;
    });

  const handleField =
    (field: keyof SessionFormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setField(field, e.target.value);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (staleDraft || pending) return;
    setPending(true);
    setError(null);
    setCreatedSessionId(null);

    // Client-side local-time check: signup close date must match session date.
    // The raw local value has the true local date (before ISO conversion).
    const closeLocalDate = isCompleteDateTime(draft.signup_close)
      ? draft.signup_close.slice(0, 10)
      : "";
    if (closeLocalDate && draft.date && closeLocalDate > draft.date) {
      setError("Sign-up close time must be on the session date (by 11:59 PM)");
      setPending(false);
      return;
    }

    const input = {
      session_type: draft.session_type,
      title: draft.title,
      date: draft.date,
      time_start: draft.time_start,
      time_end: draft.time_end,
      location_name: draft.location_name,
      location_address: draft.location_address,
      location_maps_link: draft.location_maps_link,
      player_cap: draft.player_cap ? parseInt(draft.player_cap) : null,
      // A half-filled date-time is sent as empty so validation names the field.
      signup_open: toIsoOrEmpty(draft.signup_open),
      signup_close: toIsoOrEmpty(draft.signup_close),
      notes: draft.notes,
      facilitator_id: draft.facilitator_id || null,
    };

    const parsed = parseSessionInput(input);
    if (!parsed.success) {
      setError(parsed.error);
      setPending(false);
      return;
    }

    if (isEdit) {
      const result = await updateSession(sport, session.id, parsed.data, draft.revision!);
      if ("error" in result) {
        setError(result.error);
        toast.error(result.error, { className: toastClasses.red });
      } else {
        toast.success("Session updated.", { className: toastClasses.green });
        save({ ...draft, revision: result.revision });
        onSuccess?.();
      }
    } else {
      const result = await createSession(sport, parsed.data);
      if ("error" in result) {
        setError(result.error);
        toast.error(result.error, { className: toastClasses.red });
      } else {
        setCreatedSessionId(result.sessionId);
        toast.success("Session created successfully.", {
          className: toastClasses.green,
        });
        discard();
      }
    }
    setPending(false);
  };

  const createdSessionHref = createdSessionId ? getSessionPath(sport, createdSessionId) : "#";

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 min-w-0">
      <div className="grid gap-4 grid-cols-2 min-w-0 [&>*]:min-w-0">
        <div className="space-y-2">
          <Label htmlFor="session_type">Session Type</Label>
          <Select
            value={draft.session_type}
            onValueChange={(v) => updateDraft((prev) => ({ ...prev, session_type: v }))}
          >
            <SelectTrigger id="session_type">
              <SelectValue placeholder="Select a session type" />
            </SelectTrigger>
            <SelectContent>
              {sessionTabs.map((tab) => (
                <SelectItem key={tab.value} value={tab.value}>
                  {tab.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {sportUsers && sportUsers.length > 0 && (
          <div className="space-y-2">
            <Label>
              Facilitator <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <FacilitatorSelect
              value={draft.facilitator_id || null}
              onChange={(v) => updateDraft((prev) => ({ ...prev, facilitator_id: v ?? "" }))}
              users={sportUsers}
              fullWidth
            />
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 min-w-0 overflow-hidden [&>*]:min-w-0">
        <div className="space-y-2">
          <Label htmlFor="title">
            Title <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="title"
            name="title"
            placeholder="e.g. Week 5 vs Team B"
            value={draft.title}
            onChange={handleField("title")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="date">Date</Label>
          <DatePicker
            id="date"
            label="Date"
            value={draft.date}
            onChange={(value) => setField("date", value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="player_cap">
            Player Cap <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="player_cap"
            name="player_cap"
            type="number"
            min={1}
            placeholder="No limit"
            value={draft.player_cap}
            onChange={handleField("player_cap")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="time_start">Start Time</Label>
          <TimePicker
            id="time_start"
            label="Start time"
            value={draft.time_start}
            onChange={(value) => setField("time_start", value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="time_end">End Time</Label>
          <TimePicker
            id="time_end"
            label="End time"
            value={draft.time_end}
            onChange={(value) => setField("time_end", value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="location_name">Location Name</Label>
          <Input
            id="location_name"
            name="location_name"
            placeholder="e.g. Christie Pits Diamond 1"
            required
            value={draft.location_name}
            onChange={handleField("location_name")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="location_address">Location Address</Label>
          <Input
            id="location_address"
            name="location_address"
            placeholder="e.g. 750 Bloor St W, Toronto"
            required
            value={draft.location_address}
            onChange={handleField("location_address")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="location_maps_link">
            Maps Link <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="location_maps_link"
            name="location_maps_link"
            type="url"
            placeholder="https://maps.app.goo.gl/..."
            value={draft.location_maps_link}
            onChange={handleField("location_maps_link")}
          />
          {draft.location_maps_link && /^https?:\/\/.+/.test(draft.location_maps_link) && (
            <Button
              asChild
              variant="link"
              size="xs"
              className="h-auto p-0 font-normal text-muted-foreground"
            >
              <a href={draft.location_maps_link} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Open in Maps
              </a>
            </Button>
          )}
        </div>

        <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2 min-w-0 [&>*]:min-w-0">
          <div className="space-y-2">
            <Label htmlFor="signup_open">Sign-ups Open</Label>
            <DateTimePicker
              id="signup_open"
              label="Sign-ups open"
              value={draft.signup_open}
              onChange={(value) => setField("signup_open", value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="signup_close">Sign-ups Close</Label>
              <QuickFillButton
                label="End of day"
                onClick={() =>
                  updateDraft((prev) => ({ ...prev, signup_close: endOfDayClose(prev.date) }))
                }
              />
            </div>
            <DateTimePicker
              id="signup_close"
              label="Sign-ups close"
              value={draft.signup_close}
              onChange={(value) => setField("signup_close", value)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">
          Notes <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="notes"
          name="notes"
          placeholder="Additional details about this session..."
          rows={3}
          value={draft.notes}
          onChange={handleField("notes")}
        />
      </div>

      {(staleDraft || error) && (
        <p role="alert" className={feedback.error}>
          {staleDraft ?? error}
        </p>
      )}
      {!isEdit && createdSessionId && (
        <p className={feedback.success}>
          Session created.{" "}
          <Link href={createdSessionHref} className="underline underline-offset-2">
            View the session
          </Link>
          .
        </p>
      )}

      {/* Hide inline submit when parent controls submission via formRef */}
      {!externalFormRef && (
        <Button type="submit" disabled={pending || !!staleDraft}>
          {pending
            ? isEdit
              ? "Saving..."
              : "Creating..."
            : isEdit
              ? "Save Changes"
              : "Create Session"}
        </Button>
      )}
    </form>
  );
}

// ── Dialog wrapper ───────────────────────────────────────────────

interface SessionFormDialogProps {
  onOpen?: () => void;
  sport: string;
  sessionTabs: SessionTypeOption[];
  defaultTab?: string;
  session?: EditableSession;
  sportUsers?: { id: string; name: string; isTeamMember: boolean }[];
  trigger?: ReactNode;
}

export function SessionFormDialog({
  onOpen,
  sport,
  sessionTabs,
  defaultTab,
  session,
  sportUsers,
  trigger,
}: SessionFormDialogProps) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const isEdit = !!session;
  const defaultSessionType = session?.session_type ?? defaultTab ?? sessionTabs[0]?.value ?? "";
  const serverState = sessionToFormState(session, defaultSessionType);
  const draftKey = isEdit ? `session-edit:${sport}:${session.id}` : `session-create:${sport}`;

  return (
    <FormDialog<SessionFormState>
      key={draftKey}
      draftKey={draftKey}
      serverState={serverState}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) onOpen?.();
      }}
      onSave={() => formRef.current?.requestSubmit()}
      showCloseButton
      className="sm:max-w-lg [&_form]:min-w-0 [&_form]:overflow-x-hidden [&_input]:min-w-0"
      trigger={
        trigger ?? (
          <Button variant="outline" size="sm">
            <Pencil className="h-4 w-4 mr-1.5" />
            {isEdit ? "Edit" : "Create"}
          </Button>
        )
      }
    >
      {(state) => (
        <>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit Session" : "Create Session"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Update the session details below."
                : "Fill in the details to create a new session."}
            </DialogDescription>
          </DialogHeader>
          <SessionForm
            sport={sport}
            sessionTabs={sessionTabs}
            session={session}
            sportUsers={sportUsers}
            onSuccess={() => setOpen(false)}
            formRef={formRef}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={!state.isDirty}
              onClick={() => state.discard()}
            >
              Reset
            </Button>
            <Button
              type="button"
              disabled={!state.isDirty || !!editBlockReason(session, state.draft.revision)}
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isEdit ? "Save Changes" : "Create Session"}
            </Button>
          </DialogFooter>
        </>
      )}
    </FormDialog>
  );
}
