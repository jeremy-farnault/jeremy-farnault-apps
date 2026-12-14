import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./confirm-dialog";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

function open(onConfirm: () => Promise<unknown>, onClose = vi.fn()) {
  render(<ConfirmDialog isOpen onClose={onClose} title="Delete note" onConfirm={onConfirm} />);
  return onClose;
}

describe("ConfirmDialog", () => {
  it("runs the action, then closes", async () => {
    const onConfirm = vi.fn(async () => {});
    const onClose = open(onConfirm);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("stays open and says why when the action fails", async () => {
    const onClose = open(async () => {
      throw new Error("Note not found");
    });
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Note not found"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
