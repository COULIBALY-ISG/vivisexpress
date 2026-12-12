import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetSavedAccount,
  readSavedAccounts,
  rememberSavedAccount,
  SAVED_ACCOUNTS_KEY,
} from "@/lib/saved-accounts";

describe("saved accounts", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("normalizes identifiers and updates the same account instead of duplicating it", () => {
    rememberSavedAccount({
      nom: "  Awa Diallo ",
      typeConnexion: "client_email",
      identifiant: "AWA@EXAMPLE.COM ",
      role: "client",
    });
    const accounts = rememberSavedAccount({
      nom: "Awa Traoré",
      typeConnexion: "client_email",
      identifiant: "awa@example.com",
      role: "client",
    });

    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      id: "client_email:awa@example.com",
      nom: "Awa Traoré",
      typeConnexion: "client_email",
      identifiant: "awa@example.com",
      role: "Client",
    });
  });

  it("stores supported partner roles and keeps the connection code as an identifier", () => {
    rememberSavedAccount({
      nom: "Le Poro",
      typeConnexion: "code_vivis",
      identifiant: "vv-poro26ja01",
      role: "restaurateur",
    });
    rememberSavedAccount({
      nom: "Boutique Awa",
      typeConnexion: "code_vivis",
      identifiant: "VV-FOUR26JA02",
      role: "fournisseur",
    });

    expect(readSavedAccounts()).toEqual([
      expect.objectContaining({ identifiant: "VV-FOUR26JA02", role: "Fournisseur" }),
      expect.objectContaining({ identifiant: "VV-PORO26JA01", role: "Restaurant" }),
    ]);
  });

  it("drops malformed storage and ignores invalid rows without losing valid accounts", () => {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, "not-json");
    expect(readSavedAccounts()).toEqual([]);
    expect(localStorage.getItem(SAVED_ACCOUNTS_KEY)).toBeNull();

    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify([
      { id: "bad", typeConnexion: "password", identifiant: "secret" },
      {
        id: "code_vivis:VV-LVDV26JA01",
        nom: "Mamadou",
        typeConnexion: "code_vivis",
        identifiant: "VV-LVDV26JA01",
        role: "Livreur",
      },
    ]));
    expect(readSavedAccounts()).toEqual([
      expect.objectContaining({ nom: "Mamadou", typeConnexion: "code_vivis" }),
    ]);
  });

  it("removes only the selected account and tolerates blocked storage writes", () => {
    const first = rememberSavedAccount({
      nom: "Mamadou",
      typeConnexion: "code_vivis",
      identifiant: "VV-LVDV26JA01",
      role: "livreur",
    })[0]!;
    rememberSavedAccount({
      nom: "Awa",
      typeConnexion: "client_phone",
      identifiant: "+225 07 00 00 00 00",
      role: "client",
    });

    expect(forgetSavedAccount(first.id).map((account) => account.nom)).toEqual(["Awa"]);

    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    expect(() => rememberSavedAccount({
      nom: "Admin",
      typeConnexion: "code_vivis",
      identifiant: "ADMIN-CODE",
      role: "admin",
    })).not.toThrow();
    setItem.mockRestore();
  });
});
