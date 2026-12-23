import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Card } from "./card";

afterEach(cleanup);

describe("Card", () => {
  it("draws the element it is given, with its content and attributes", () => {
    render(
      <ul>
        <Card as="li" size="list" aria-label="Salary">
          42,000
        </Card>
      </ul>
    );
    const card = screen.getByRole("listitem", { name: "Salary" });
    expect(card.textContent).toBe("42,000");
  });

  it("is a div by default", () => {
    render(<Card data-testid="card">Panel</Card>);
    expect(screen.getByTestId("card").tagName).toBe("DIV");
  });
});
