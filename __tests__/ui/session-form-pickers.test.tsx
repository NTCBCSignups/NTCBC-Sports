// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SessionForm, { sessionToFormState } from "@/components/sports/session/session-form";
import { Configurator } from "@/components/shared/configurator";
import { createSession } from "@/lib/actions/sessions";

vi.mock("@/lib/actions/sessions", () => ({ createSession: vi.fn(), updateSession: vi.fn() }));
vi.mock("@/components/sports/route-navigation", () => ({
  RouteLink: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const tabs = [{ value: "open", label: "Open gym" }];

function renderForm(initial: Partial<ReturnType<typeof sessionToFormState>> = {}) {
  const state = { ...sessionToFormState(undefined, "open"), ...initial };
  render(
    <Configurator draftKey="test-session-form" serverState={state}>
      <SessionForm sport="basketball" sessionTabs={tabs} />
    </Configurator>,
  );
}

it("shows the stored date and times in the pickers", () => {
  renderForm({
    date: "2026-06-01",
    time_start: "19:00:00",
    time_end: "21:30",
    signup_close: "2026-06-01T23:59",
  });
  expect(screen.getByRole("button", { name: "Date: Monday, Jun 1, 2026" })).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Start time, hour" }).textContent).toBe("7");
  expect(screen.getByRole("combobox", { name: "Start time, minute" }).textContent).toBe("00");
  expect(screen.getByRole("combobox", { name: "Start time, AM or PM" }).textContent).toBe("PM");
  expect(screen.getByRole("combobox", { name: "End time, minute" }).textContent).toBe("30");
  // 11:59 is off the five-minute grid and must still be shown.
  expect(screen.getByRole("combobox", { name: "Sign-ups close time, minute" }).textContent).toBe(
    "59",
  );
  expect(screen.getByRole("button", { name: /^Sign-ups close date: Monday, Jun 1/ })).toBeTruthy();
});

it("picks a date from the calendar", async () => {
  renderForm({ date: "2026-06-01" });
  fireEvent.click(screen.getByRole("button", { name: /^Date:/ }));
  const day = await screen.findByRole("button", { name: /June 15th, 2026/ });
  fireEvent.click(day);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Date: Monday, Jun 15, 2026" })).toBeTruthy(),
  );
});

it("names the missing field instead of saving a half-filled form", async () => {
  renderForm({
    date: "2026-06-01",
    time_start: "19:00",
    time_end: "21:00",
    location_name: "Gym",
    location_address: "1 Main St",
    signup_open: "2026-05-25T",
    signup_close: "2026-06-01T21:00",
  });
  fireEvent.submit(screen.getByRole("button", { name: /^Date:/ }).closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toMatch(/sign-up open time is required/i);
  expect(createSession).not.toHaveBeenCalled();
});

it("keeps the default sign-up times in step with the session date", async () => {
  // Close and open hold the defaults for this date and end time.
  renderForm({
    date: "2026-06-01",
    time_end: "21:00",
    signup_close: "2026-06-01T21:00",
    signup_open: "2026-05-25T21:00",
  });
  fireEvent.click(screen.getByRole("button", { name: /^Date:/ }));
  fireEvent.click(await screen.findByRole("button", { name: /June 15th, 2026/ }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /^Sign-ups close date: Monday, Jun 15/ }),
    ).toBeTruthy(),
  );
  expect(screen.getByRole("button", { name: /^Sign-ups open date: Monday, Jun 8/ })).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Sign-ups close time, hour" }).textContent).toBe("9");
});

it("leaves sign-up times the admin set by hand", async () => {
  renderForm({
    date: "2026-06-01",
    time_end: "21:00",
    signup_close: "2026-06-01T18:30",
    signup_open: "2026-05-20T09:00",
  });
  fireEvent.click(screen.getByRole("button", { name: /^Date:/ }));
  fireEvent.click(await screen.findByRole("button", { name: /June 15th, 2026/ }));

  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Date: Monday, Jun 15, 2026" })).toBeTruthy(),
  );
  expect(screen.getByRole("button", { name: /^Sign-ups close date: Monday, Jun 1,/ })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: /^Sign-ups open date: Wednesday, May 20/ }),
  ).toBeTruthy();
});

const closeTime = () =>
  ["hour", "minute", "AM or PM"]
    .map((part) => screen.getByRole("combobox", { name: `Sign-ups close time, ${part}` }))
    .map((select) => select.textContent)
    .join(" ");

it("End of day closes sign-ups at 11:59 PM on the session date", () => {
  renderForm({ date: "2026-06-01", time_end: "21:00", signup_close: "2026-06-01T21:00" });
  fireEvent.click(screen.getByRole("button", { name: "End of day" }));
  expect(closeTime()).toBe("11 59 PM");
  expect(screen.getByRole("button", { name: /^Sign-ups close date: Monday, Jun 1,/ })).toBeTruthy();
});

it("End of day works before a date is chosen, and takes the date once there is one", async () => {
  renderForm();
  fireEvent.click(screen.getByRole("button", { name: "End of day" }));
  expect(closeTime()).toBe("11 59 PM");

  fireEvent.click(screen.getByRole("button", { name: "Date" }));
  fireEvent.click(await screen.findByRole("button", { name: /15th/ }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Sign-ups close date: .* 15, / })).toBeTruthy(),
  );
  expect(closeTime()).toBe("11 59 PM");
});

it("an End of day close moves with the session date while creating", async () => {
  renderForm({ date: "2026-06-01", time_end: "21:00", signup_close: "2026-06-01T21:00" });
  fireEvent.click(screen.getByRole("button", { name: "End of day" }));
  fireEvent.click(screen.getByRole("button", { name: /^Date:/ }));
  fireEvent.click(await screen.findByRole("button", { name: /June 15th, 2026/ }));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /^Sign-ups close date: Monday, Jun 15/ }),
    ).toBeTruthy(),
  );
  expect(closeTime()).toBe("11 59 PM");
});
