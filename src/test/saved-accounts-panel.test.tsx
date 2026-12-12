import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SavedAccountsPanel } from "@/components/saved-accounts-panel";
import type { SavedAccount } from "@/lib/saved-accounts";

const account: SavedAccount = {
  id: "client_email:awa@example.com",
  nom: "Awa Diallo",
  typeConnexion: "client_email",
  identifiant: "awa@example.com",
  role: "Client",
};

describe("Saved accounts panel", () => {
  it("lists the account identity and role with a device-removal action", () => {
    render(<SavedAccountsPanel accounts={[account]} onSelect={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Continuer avec un compte enregistré" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Awa Diallo, awa@example.com, Client/ })).toBeInTheDocument();
    expect(screen.getByText("AD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Supprimer Awa Diallo de cet appareil" })).toHaveClass("size-11");
  });

  it("selects the account and removes it without triggering selection", () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(<SavedAccountsPanel accounts={[account]} onSelect={onSelect} onRemove={onRemove} />);

    fireEvent.click(screen.getByRole("button", { name: /Awa Diallo, awa@example.com, Client/ }));
    expect(onSelect).toHaveBeenCalledWith(account);

    fireEvent.click(screen.getByRole("button", { name: "Supprimer Awa Diallo de cet appareil" }));
    expect(onRemove).toHaveBeenCalledWith(account);
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("does not render an empty section", () => {
    const { container } = render(<SavedAccountsPanel accounts={[]} onSelect={vi.fn()} onRemove={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
