import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PublicServices } from "@/components/public-services";

describe("Public service cards", () => {
  it.each([
    ["Restaurants & maquis", "Découvrez les restaurants et maquis", "🍔"],
    ["Courses & provisions", "Le service vous permet de demander", "🥬"],
    ["Envoi de colis", "Organisez le transport d’un colis", "🍱"],
    ["Livraison & suivi", "Connectez-vous avec votre code VIVIS", "🍕"],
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
