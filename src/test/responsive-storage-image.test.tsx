import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResponsiveStorageImage } from "@/components/responsive-storage-image";

describe("ResponsiveStorageImage", () => {
  it("uses responsive lazy-loaded Supabase transforms and falls back to the original URL", () => {
    const source = "https://project.supabase.co/storage/v1/object/public/menu/garba.jpg";
    render(<ResponsiveStorageImage src={source} alt="Garba" loading="lazy" />);

    const image = screen.getByRole("img", { name: "Garba" });
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("decoding", "async");
    expect(image.getAttribute("srcset")).toContain("320w");
    expect(image.getAttribute("src")).toContain("/storage/v1/render/image/public/");

    fireEvent.error(image);

    expect(image).toHaveAttribute("src", source);
    expect(image).not.toHaveAttribute("srcset");
  });

  it("keeps external image URLs unchanged", () => {
    const source = "https://images.example.test/meal.jpg";
    render(<ResponsiveStorageImage src={source} alt="Repas" />);

    const image = screen.getByRole("img", { name: "Repas" });
    expect(image).toHaveAttribute("src", source);
    expect(image).not.toHaveAttribute("srcset");
  });
});
