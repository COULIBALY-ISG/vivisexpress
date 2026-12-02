import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RotatingFoodImage } from "@/components/rotating-food-image";

describe("RotatingFoodImage", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows each food image in sequence every five seconds", () => {
    const { container } = render(<RotatingFoodImage />);
    const images = container.querySelectorAll("img");

    expect(images).toHaveLength(4);
    expect(images[0]).toHaveAttribute("src", "/burger.jpeg");
    expect(images[0]).toHaveAttribute("data-active", "true");

    act(() => vi.advanceTimersByTime(5000));
    expect(images[1]).toHaveAttribute("src", "/tacos-crispy.jpeg");
    expect(images[1]).toHaveAttribute("data-active", "true");

    act(() => vi.advanceTimersByTime(10000));
    expect(images[3]).toHaveAttribute("src", "/steak-cuit.jpeg");
    expect(images[3]).toHaveAttribute("data-active", "true");

    act(() => vi.advanceTimersByTime(5000));
    expect(images[0]).toHaveAttribute("data-active", "true");
  });
});
