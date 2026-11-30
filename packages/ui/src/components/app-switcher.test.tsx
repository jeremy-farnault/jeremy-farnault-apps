import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Role } from "../config/apps";
import { AppSwitcher } from "./app-switcher";
import { ViewerRoleProvider } from "./viewer-role";

afterEach(cleanup);

async function openSwitcher(role: Role | undefined) {
  render(
    <ViewerRoleProvider role={role}>
      <AppSwitcher />
    </ViewerRoleProvider>
  );
  await userEvent.click(screen.getByRole("button", { name: "Open app switcher" }));
}

describe("AppSwitcher", () => {
  it("marks gated apps as locked for a basic viewer, and keeps them as links", async () => {
    await openSwitcher("basic");
    expect(screen.getByRole("link", { name: "Aider (needs approval)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Noter" })).toBeTruthy();
  });

  it.each(["approved", "admin"] as const)("shows no locks to an %s viewer", async (role) => {
    await openSwitcher(role);
    expect(screen.queryAllByTestId("app-lock")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Aider" })).toBeTruthy();
  });

  it("shows no locks while the viewer's role isn't known", async () => {
    await openSwitcher(undefined);
    expect(screen.queryAllByTestId("app-lock")).toHaveLength(0);
  });
});
