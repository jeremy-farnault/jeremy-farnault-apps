import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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

  it("offers Request access", () => {
    render(<LockedApp appName="Aider" reason="r" requested={false} onRequestAccess={() => {}} />);
    expect(button("Request access").disabled).toBe(false);
  });

  it("can't be pressed until requesting is wired", () => {
    render(<LockedApp appName="Aider" reason="r" requested={false} />);
    expect(button("Request access").disabled).toBe(true);
  });

  it("shows Requested once the viewer has asked", () => {
    render(<LockedApp appName="Aider" reason="r" requested onRequestAccess={() => {}} />);
    expect(button("Requested").disabled).toBe(true);
  });
});
