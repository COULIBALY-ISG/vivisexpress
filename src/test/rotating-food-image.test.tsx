import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RotatingFoodImage } from "@/components/rotating-food-image";

describe("RotatingFoodImage", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows each food image in sequence every five seconds", () => {
    const { container } = render(<RotatingFoodImage />);
    const getImage = () => container.querySelector("img");

    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(getImage()).toHaveAttribute("src", "/burger.jpeg");
    expect(getImage()).toHaveAttribute("data-active", "true");

    act(() => vi.advanceTimersByTime(5000));
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(getImage()).toHaveAttribute("src", "/tacos-crispy.jpeg");

    act(() => vi.advanceTimersByTime(10000));
    expect(getImage()).toHaveAttribute("src", "/steak-cuit.jpeg");

    act(() => vi.advanceTimersByTime(5000));
    expect(getImage()).toHaveAttribute("src", "/burger.jpeg");
  });
});
