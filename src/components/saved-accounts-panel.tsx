import { X } from "lucide-react";
import type { SavedAccount } from "@/lib/saved-accounts";

export function SavedAccountsPanel({
  accounts,
  onSelect,
  onRemove,
}: {
  accounts: SavedAccount[];
  onSelect: (account: SavedAccount) => void;
  onRemove: (account: SavedAccount) => void;
}) {
  if (accounts.length === 0) return null;

  return (
    <section
      aria-labelledby="saved-accounts-title"
      className="mb-4 rounded-3xl border border-border/80 bg-card p-3 text-card-foreground shadow-soft sm:p-4"
    >
      <h2 id="saved-accounts-title" className="px-1 pb-2 text-sm font-bold text-foreground">
        Continuer avec un compte enregistré
      </h2>
      <ul className="space-y-2">
        {accounts.map((account) => {
          const initials = account.nom
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0]?.toLocaleUpperCase("fr-FR") ?? "")
            .join("");
          return (
            <li key={account.id} className="flex min-w-0 items-center gap-1 rounded-2xl border border-border/70 bg-background p-1.5 transition-colors hover:bg-muted/50">
              <button
                type="button"
                onClick={() => onSelect(account)}
                aria-label={`Continuer avec ${account.nom}, ${account.identifiant}, ${account.role}`}
                className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-extrabold text-primary">
                  {initials || "V"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="max-w-full truncate text-sm font-bold text-foreground">{account.nom}</span>
                    <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                      {account.role}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{account.identifiant}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemove(account)}
                aria-label={`Supprimer ${account.nom} de cet appareil`}
                title="Supprimer de cet appareil"
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
