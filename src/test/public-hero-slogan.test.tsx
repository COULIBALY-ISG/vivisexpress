import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicHeroSlogan } from "@/components/public-hero-slogan";

describe("Public hero slogans", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("rotates both messages every five seconds", () => {
    render(<PublicHeroSlogan className="" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Vos envies, vos courses, livrées simplement.",
    );

    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Tout devant votre porte.");

    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Vos envies, vos courses, livrées simplement.",
    );
  });
});
