import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/orders.functions", () => ({ adjustWallet: vi.fn() }));

import { Wallets } from "@/components/wallets";
import { summarizeWallets } from "@/lib/wallets";

describe("Admin personal wallet panel", () => {
  it("collapses and expands its controls when its heading is clicked", () => {
    render(
      <Wallets
        summary={summarizeWallets([], [])}
        admin
        adminCode="ADMIN"
        loading={false}
        error=""
        refresh={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Portefeuilles" }));
    const toggle = screen.getByRole("button", { name: /Mon portefeuille personnel admin/ });
    const amountInput = screen.getByLabelText("Montant personnel");

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(amountInput).toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(amountInput).not.toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(amountInput).toBeVisible();
  });
});
