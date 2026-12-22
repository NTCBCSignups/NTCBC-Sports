// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Configurator } from "@/components/shared/configurator";
import SessionForm, { sessionToFormState } from "@/components/sports/session/session-form";
import { updateSession } from "@/lib/actions/sessions";
import { VALID_SESSION_INPUT } from "../fixtures/session";
import { sessionPageState } from "@/lib/session-detail-cache";

vi.mock("@/lib/actions/sessions", () => ({ updateSession: vi.fn() }));

const session = { ...VALID_SESSION_INPUT, facilitator_id: null, id: "a", revision: 3 };
const key = "session-edit:soccer:a";
const fields = sessionToFormState(session, "regular");

function editor(revision?: number) {
  const row = { ...session, revision };
  return (
    <Configurator draftKey={key} serverState={sessionToFormState(row, "regular")}>
      <SessionForm sport="soccer" sessionTabs={[]} session={row} />
    </Configurator>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

it("renders an unversioned admin session without allowing an unguarded save", () => {
  const legacyRow = { ...VALID_SESSION_INPUT, facilitator_id: null, id: "a" };
  const page = sessionPageState.parse({
    admin: true,
    facilitator: false,
    signupRole: 1,
    requestStatus: null,
    notes: null,
    cancellationReason: null,
    editor: { session: legacyRow, tabs: [] },
  });
  render(editor(page.editor?.session.revision));
  expect(screen.getByRole("alert").textContent).toMatch(/migration.*reload/i);
  fireEvent.submit(screen.getByDisplayValue(session.title).closest("form")!);
  expect(updateSession).not.toHaveBeenCalled();
});

it.each([undefined, 2])("never promotes a restored draft at revision %s", (revision) => {
  const draft = { ...fields, title: "My unsaved title", revision };
  localStorage.setItem(
    "configurator:" + key,
    JSON.stringify({ draft, savedAt: Date.now(), serverSnapshot: JSON.stringify(fields) }),
  );
  render(editor(3));
  expect(screen.getByRole("alert").textContent).toMatch(/out of date.*reload/i);
  fireEvent.submit(screen.getByDisplayValue(draft.title).closest("form")!);
  expect(updateSession).not.toHaveBeenCalled();
});

it("keeps a cached editor's changes on a server conflict and does not rebase when fresh props arrive", async () => {
  vi.mocked(updateSession).mockResolvedValueOnce({ error: "Session changed. Reload the page." });
  const view = render(editor(3));
  const title = screen.getByDisplayValue(session.title);
  fireEvent.change(title, { target: { value: "My changes" } });
  fireEvent.submit(title.closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toMatch(/reload/i);
  expect(updateSession).toHaveBeenCalledWith(
    "soccer",
    session.id,
    expect.objectContaining({ title: "My changes" }),
    3,
  );
  view.rerender(editor(4));
  fireEvent.submit(screen.getByDisplayValue("My changes").closest("form")!);
  expect(updateSession).toHaveBeenCalledTimes(1);
});
