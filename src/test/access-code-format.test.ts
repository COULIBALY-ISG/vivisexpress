import { describe, expect, it } from "vitest";
import {
  businessCodeInitials,
  personCodeInitials,
} from "@/lib/access-code-format";

describe("Access-code initials", () => {
  it("uses family-name then given-name initials and normalizes accents", () => {
    expect(personCodeInitials("Diabaté", "Vivis")).toBe("DV");
  });

  it("uses the first two commercial-name word initials", () => {
    expect(businessCodeInitials("Maquis Le Poro")).toBe("ML");
  });

  it("uses two letters from a one-word business name", () => {
    expect(businessCodeInitials("KFC")).toBe("KF");
  });

  it("rejects a commercial name that cannot produce two initials", () => {
    expect(() => businessCodeInitials("X")).toThrow(
      "Le nom commercial doit contenir au moins deux lettres ou chiffres",
    );
  });
});
