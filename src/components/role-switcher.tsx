import { Bike, ChevronDown, Crown, ShieldCheck, Store } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type SwitchableRole = "ceo" | "driver" | "admin" | "restaurant";

const roleMeta: Record<SwitchableRole, { label: string; shortLabel: string; description: string; icon: typeof Crown; tone: string; badge: string }> = {
  ceo: { label: "Espace CEO", shortLabel: "CEO", description: "Pilotage & Finance", icon: Crown, tone: "bg-amber-400/20 text-amber-50 border-amber-200/35", badge: "bg-amber-300 text-amber-950" },
  admin: { label: "Espace Admin", shortLabel: "Admin", description: "Commandes & Dispatch", icon: ShieldCheck, tone: "bg-sky-400/20 text-sky-50 border-sky-200/35", badge: "bg-sky-300 text-sky-950" },
  restaurant: { label: "Espace Restaurant", shortLabel: "Resto", description: "Gestion du commerce", icon: Store, tone: "bg-emerald-400/20 text-emerald-50 border-emerald-200/35", badge: "bg-emerald-300 text-emerald-950" },
  driver: { label: "Espace Livreur", shortLabel: "Livreur", description: "Courses & encaissements", icon: Bike, tone: "bg-orange-400/20 text-orange-50 border-orange-200/35", badge: "bg-orange-300 text-orange-950" },
};

export function RoleSwitcher({
  activeView,
  allowedRoles,
  onChange,
  disabled = false,
  activeDeliveryCount = 0,
  restaurantBadgeCount = 0,
}: {
  activeView: SwitchableRole;
  allowedRoles: string[];
  onChange: (view: SwitchableRole) => void;
  disabled?: boolean;
  activeDeliveryCount?: number;
  restaurantBadgeCount?: number;
}) {
  const visibleRoles = (["ceo", "admin", "restaurant", "driver"] as const)
    .filter((role) => allowedRoles.includes(role));
  if (visibleRoles.length < 2 || !visibleRoles.includes(activeView)) return null;

  const active = roleMeta[activeView];
  const badgeFor = (role: SwitchableRole) => role === "restaurant" ? restaurantBadgeCount : 0;
  if (visibleRoles.length === 2) {
    const target = visibleRoles.find((role) => role !== activeView)!;
    const TargetIcon = roleMeta[target].icon;
    const directLabel = activeView === "ceo" && target === "driver"
      ? "Passer en Livreur"
      : roleMeta[target].label;
    return (
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(target)}
          disabled={disabled}
          aria-label={directLabel}
          title={directLabel}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-sm transition duration-200 hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-60 sm:min-h-10 sm:gap-2 sm:px-3.5 sm:text-sm ${roleMeta[target].tone}`}
        >
          <TargetIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="whitespace-nowrap">{disabled ? "Bascule…" : directLabel}</span>
          {badgeFor(target) > 0 && <span className={`grid min-w-5 place-items-center rounded-full px-1 text-[10px] font-extrabold ${roleMeta[target].badge}`}>{badgeFor(target)}</span>}
        </button>
        {activeView === "ceo" && activeDeliveryCount > 0 && (
          <span className="max-w-28 text-[10px] font-semibold leading-tight text-white/85 sm:max-w-none sm:text-xs">
            {activeDeliveryCount} course{activeDeliveryCount === 1 ? "" : "s"} en cours
          </span>
        )}
      </div>
    );
  }

  const ActiveIcon = active.icon;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={`Espace actif : ${active.label}. Changer d’espace`}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-60 sm:min-h-10 sm:gap-2 sm:px-3.5 sm:text-sm ${active.tone}`}
          >
            <ActiveIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="whitespace-nowrap">{active.shortLabel}</span>
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />
            {activeView === "ceo" && activeDeliveryCount > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-white/20 px-1 text-[10px] font-extrabold">{activeDeliveryCount}</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="z-[80] w-64 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl">
          {visibleRoles.map((role) => {
            const item = roleMeta[role];
            const Icon = item.icon;
            const badgeCount = badgeFor(role);
            return (
              <DropdownMenuItem
                key={role}
                onSelect={() => { if (role !== activeView) onChange(role); }}
                disabled={role === activeView || disabled}
                className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 focus:bg-accent ${role === activeView ? "bg-accent/70" : ""}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${item.badge}`}><Icon aria-hidden="true" className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">{item.label}</span>
                  <span className="block text-[10px] text-muted-foreground">{item.description}</span>
                </span>
                {badgeCount > 0 && <span aria-label={`${badgeCount} commande(s) à valider`} className={`grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${item.badge}`}>{badgeCount}</span>}
                {role === "ceo" && activeDeliveryCount > 0 && role !== activeView && <span className="text-[9px] font-semibold text-muted-foreground">{activeDeliveryCount} en cours</span>}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {activeView === "ceo" && activeDeliveryCount > 0 && (
        <span className="max-w-24 text-[10px] font-semibold leading-tight text-white/85 sm:max-w-none sm:text-xs">
          {activeDeliveryCount} course{activeDeliveryCount === 1 ? "" : "s"} en cours
        </span>
      )}
    </div>
  );
}
