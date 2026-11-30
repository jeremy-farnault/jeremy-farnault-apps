import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LockedApp } from "./locked-app";

afterEach(cleanup);

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("LockedApp", () => {
  it("says which app is locked and why", () => {
    render(
      <LockedApp appName="Aider" reason="Aider runs on a small home server." requested={false} />
    );
    expect(screen.getByRole("heading", { name: "Aider needs approval" })).toBeTruthy();
    expect(screen.getByText(/Aider runs on a small home server\./)).toBeTruthy();
  });

  it("can't be pressed without a way to request", () => {
    render(<LockedApp appName="Aider" reason="r" requested={false} />);
    expect(button("Request access").disabled).toBe(true);
  });

  it("sends the request once and then shows Requested", async () => {
    const onRequestAccess = vi.fn(async () => {});
    render(
      <LockedApp appName="Aider" reason="r" requested={false} onRequestAccess={onRequestAccess} />
    );

    await userEvent.click(button("Request access"));

    expect(onRequestAccess).toHaveBeenCalledTimes(1);
    expect(button("Requested").disabled).toBe(true);
  });

  it("shows Requested when the viewer has already asked", () => {
    render(<LockedApp appName="Aider" reason="r" requested onRequestAccess={async () => {}} />);
    expect(button("Requested").disabled).toBe(true);
  });

  it("offers the button again when the request fails", async () => {
    const onRequestAccess = vi.fn(async () => {
      throw new Error("down");
    });
    render(
      <LockedApp appName="Aider" reason="r" requested={false} onRequestAccess={onRequestAccess} />
    );

    await userEvent.click(button("Request access"));

    expect(screen.getByRole("alert").textContent).toContain("didn't go through");
    expect(button("Request access").disabled).toBe(false);
  });
});
