import { ActionError } from "@jf/auth/action";
import { describe, expect, it } from "vitest";
import { isUniqueViolation, withUniqueName } from "./unique-name";

const violation = Object.assign(new Error("duplicate key"), { code: "23505" });

describe("isUniqueViolation", () => {
  it("finds the code on the error or a wrapped cause", () => {
    expect(isUniqueViolation(violation)).toBe(true);
    expect(isUniqueViolation(Object.assign(new Error("query failed"), { cause: violation }))).toBe(
      true
    );
  });

  it("ignores other errors", () => {
    expect(isUniqueViolation(Object.assign(new Error("x"), { code: "23503" }))).toBe(false);
    expect(isUniqueViolation("nope")).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});

describe("withUniqueName", () => {
  it("returns the write's result", async () => {
    await expect(withUniqueName("Salary", async () => 1)).resolves.toBe(1);
  });

  it("names the clash", async () => {
    const write = withUniqueName("Salary", async () => {
      throw Object.assign(new Error("query failed"), { cause: violation });
    });
    await expect(write).rejects.toBeInstanceOf(ActionError);
    await expect(write).rejects.toThrow("“Salary” already exists");
  });

  it("passes other errors through", async () => {
    const boom = new Error("boom");
    await expect(
      withUniqueName("Salary", async () => {
        throw boom;
      })
    ).rejects.toBe(boom);
  });
});
