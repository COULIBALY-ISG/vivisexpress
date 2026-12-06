import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { AppThemeProvider, ThemeToggle } from "@/components/app-theme";

describe("App theme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset["theme"];
  });

  it("switches between themes and restores the selected theme after remounting", async () => {
    const firstRender = render(
      <AppThemeProvider>
        <ThemeToggle />
      </AppThemeProvider>,
    );

    const enableDeliveryTheme = await screen.findByRole("button", {
      name: "Activer le thème sombre livraison",
    });
    fireEvent.click(enableDeliveryTheme);

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-theme", "night-delivery");
      expect(window.localStorage.getItem("vivis-theme")).toBe("night-delivery");
    });

    firstRender.unmount();
    render(
      <AppThemeProvider>
        <ThemeToggle />
      </AppThemeProvider>,
    );

    await screen.findByRole("button", { name: "Activer le thème terracotta" });
    expect(document.documentElement).toHaveAttribute("data-theme", "night-delivery");
  });
});
