import { PencilSimpleIcon } from "@phosphor-icons/react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "./icon-button";

afterEach(cleanup);

describe("IconButton", () => {
  it("is named by its label, which is also its tooltip", async () => {
    const onClick = vi.fn();
    render(<IconButton icon={PencilSimpleIcon} label="Edit" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Edit" });
    expect(button.getAttribute("title")).toBe("Edit");
    expect(button.getAttribute("type")).toBe("button");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("says whether a toggle is pressed, and only for toggles", () => {
    render(
      <>
        <IconButton icon={PencilSimpleIcon} label="Toggle" pressed={false} />
        <IconButton icon={PencilSimpleIcon} label="Plain" />
      </>
    );
    expect(screen.getByRole("button", { name: "Toggle" }).getAttribute("aria-pressed")).toBe(
      "false"
    );
    expect(screen.getByRole("button", { name: "Plain" }).hasAttribute("aria-pressed")).toBe(false);
  });

  it("can't be clicked while loading", () => {
    render(<IconButton icon={PencilSimpleIcon} label="Save" loading />);
    const button = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});
