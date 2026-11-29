import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ViewToggle } from "./view-toggle";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams("month=2026-11&view=log"),
}));

afterEach(() => {
  cleanup();
  replace.mockReset();
});

describe("ViewToggle", () => {
  it("marks the current view", () => {
    render(<ViewToggle views={["log", "data"]} view="log" />);
    expect(screen.getByRole("button", { name: "log" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "data" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("puts the chosen view in the URL and keeps the other params", async () => {
    render(<ViewToggle views={["log", "data"]} view="log" />);
    await userEvent.click(screen.getByRole("button", { name: "data" }));
    expect(replace).toHaveBeenCalledWith("/?month=2026-11&view=data");
  });
});
