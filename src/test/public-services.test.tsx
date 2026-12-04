import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PublicServices } from "@/components/public-services";

describe("Public service cards", () => {
  it("shows the VIVIS brand and animated contours on the four ordered service shapes", () => {
    const { container } = render(
      <PublicServices onBrowseRestaurants={vi.fn()} onLogin={vi.fn()} />,
    );

    const services = screen.getByRole("group", { name: "Services VIVIS" });
    const buttons = within(services).getAllByRole("button");

    expect(container.querySelector(".public-services-brand")).toBeInTheDocument();
    expect(buttons).toHaveLength(4);
    expect(buttons.map((button) => button.getAttribute("data-service-color"))).toEqual([
      "orange",
      "emerald",
      "amber",
      "rose",
    ]);
    expect(
      buttons.every((button) => button.querySelector(".public-service-blob__orbit") !== null),
    ).toBe(true);
  });

  it.each([
    ["Restaurants & maquis", "Découvrez les restaurants et maquis", "🍔"],
    ["Envoi de colis", "Organisez le transport d’un colis", "📦"],
    ["Courses & provisions", "Le service vous permet de demander", "🛒"],
    ["Livraison & suivi", "Connectez-vous avec votre code VIVIS", "🚚"],
  ])("opens a detailed description for %s with its matching icon", (title, details, emoji) => {
    render(<PublicServices onBrowseRestaurants={vi.fn()} onLogin={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: new RegExp(title) }));

    expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(details))).toBeInTheDocument();
    expect(screen.getByText(emoji)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /Voir les restaurants|Accéder au service|Envoyer un colis|Se connecter/,
      }),
    ).toBeInTheDocument();
  });

  it("opens restaurant browsing from its service description", () => {
    const onBrowseRestaurants = vi.fn();
    const onLogin = vi.fn();
    render(<PublicServices onBrowseRestaurants={onBrowseRestaurants} onLogin={onLogin} />);

    fireEvent.click(screen.getByRole("button", { name: /Restaurants & maquis/ }));
    fireEvent.click(screen.getByRole("button", { name: "Voir les restaurants" }));

    expect(onBrowseRestaurants).toHaveBeenCalledOnce();
    expect(onLogin).not.toHaveBeenCalled();
  });
});
