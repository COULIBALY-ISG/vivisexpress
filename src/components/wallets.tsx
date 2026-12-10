import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RefreshCw, ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fcfa } from "@/lib/vivis";
import type { WalletSummary, WalletTransaction } from "@/lib/wallets";
import { adjustWallet } from "@/lib/orders.functions";
import { AccordionSection, ManagementMenuGrid } from "@/components/accordion-section";

type WalletAdjustmentRequest = {
  ownerCode: string;
  action: "credit" | "debit" | "reset" | "reversal";
  amount?: number;
  reason: string;
  orderId?: string;
  adjustmentId?: string;
};

const signedAmount = (amount: number) => `${amount < 0 ? "−" : "+"}${fcfa(Math.abs(amount))}`;
const walletDate = (value: string | null) => {
  if (!value) return "Date non renseignée";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date non renseignée" : new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
};

export function Wallets({ summary, admin, adminCode, loading, error, refresh }: {
  summary: WalletSummary | null;
  admin: boolean;
  adminCode?: string;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminPersonalWalletOpen, setAdminPersonalWalletOpen] = useState(true);
  const saveAdjustment = useServerFn(adjustWallet);
  const w = summary?.drivers.find((d) => d.code === selected) ?? (!admin ? summary?.drivers[0] : undefined);

  const commitAdjustment = async (request: WalletAdjustmentRequest) => {
    if (!adminCode || busy) return false;
    setBusy(true);
    try {
      await saveAdjustment({ data: { code: adminCode, ...request } });
      await refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Impossible de modifier le portefeuille");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const resetWallet = async (ownerCode: string, label: string) => {
    if (!window.confirm(`Réinitialiser le solde crédité de ${label} ? Les commandes payées et les anciennes écritures resteront conservées.`)) return;
    const reason = window.prompt("Motif de la réinitialisation :", "Réinitialisation demandée par l’administrateur");
    if (!reason?.trim()) return;
    if (await commitAdjustment({ ownerCode, action: "reset", reason: reason.trim() }))
      toast.success(`Réinitialisation de ${label} enregistrée`);
  };

  const addAdminEntry = async (action: "credit" | "debit") => {
    const amount = Number(amountInput);
    if (!Number.isSafeInteger(amount) || amount <= 0 || !reasonInput.trim()) {
      toast.error("Indiquez un montant entier positif et un motif");
      return;
    }
    if (await commitAdjustment({
      ownerCode: "__ADMIN__",
      action,
      amount,
      reason: reasonInput.trim(),
    })) {
      setAmountInput("");
      setReasonInput("");
      toast.success(action === "credit" ? "Crédit personnel admin ajouté" : "Débit personnel admin ajouté");
    }
  };

  const reverseTransaction = async (ownerCode: string, transaction: WalletTransaction) => {
    const reason = window.prompt(`Motif de la correction de « ${transaction.ref} » :`);
    if (!reason?.trim()) return;
    if (!window.confirm(`Ajouter une écriture compensatoire de ${fcfa(Math.abs(transaction.driver))} ? L’écriture d’origine sera conservée.`)) return;
    const source = transaction.action === "order" && transaction.sourceOrderId
      ? { orderId: transaction.sourceOrderId }
      : transaction.adjustmentId ? { adjustmentId: transaction.adjustmentId } : null;
    if (!source) return;
    if (await commitAdjustment({ ownerCode, action: "reversal", reason: reason.trim(), ...source }))
      toast.success("Correction enregistrée; l’écriture d’origine est conservée");
  };

  const transactionHistory = (transactions: WalletTransaction[], ownerCode: string) => (
    <>
      {transactions.length === 0 && <p className="text-sm text-muted-foreground">Aucune écriture pour l’instant.</p>}
      {transactions.map((t) => (
        <div key={t.id} className="border-b py-3 text-sm last:border-0">
          <div className="flex flex-wrap justify-between gap-2">
            <b>{t.ref}</b>
            <b className={t.driver < 0 ? "text-destructive" : "text-success"}>{signedAmount(t.driver)}</b>
          </div>
          <p className="text-xs text-muted-foreground">
            {walletDate(t.date)}
            {t.vivis ? ` · VIVIS : ${signedAmount(t.vivis)}` : ""}
          </p>
          {t.reason && <p className="text-xs text-muted-foreground">Motif : {t.reason}</p>}
          {t.reversed && <p className="text-xs font-medium text-destructive">Crédit corrigé — historique d’origine conservé</p>}
          {!t.reversed && t.neutralized && <p className="text-xs text-muted-foreground">Solde remis à zéro après cette écriture</p>}
          {admin && !t.reversed && !t.neutralized && (t.action === "order" || t.adjustmentId) && (
            <Button size="sm" variant="ghost" className="mt-1 h-8 text-destructive" disabled={busy}
              onClick={() => void reverseTransaction(ownerCode, t)}>
              Corriger cette écriture
            </Button>
          )}
        </div>
      ))}
    </>
  );

  return <ManagementMenuGrid><AccordionSection title={admin ? "Portefeuilles" : "Mon portefeuille"} leading={<Wallet className="size-4" />} managementTone="finance" contentClassName="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <Button size="icon" variant="ghost" aria-label="Actualiser les portefeuilles" title="Actualiser" disabled={loading} onClick={() => void refresh()}>
        <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
      </Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!summary && <p className="text-sm text-muted-foreground">{loading ? "Chargement des portefeuilles…" : "Portefeuilles indisponibles."}</p>}
    {summary && <>
      <div className="border-b pb-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Wallet className="size-4" />{admin ? "Portefeuille global VIVIS" : "Gains crédités"}
        </p>
        <p className="mt-2 text-3xl font-extrabold text-primary">{fcfa(admin ? summary.vivis : w?.earnings ?? 0)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{admin ? summary.paid : w?.paid ?? 0} livraison(s) payée(s)</p>
        {admin && summary.restaurantCommission > 0 && <p className="mt-1 text-xs text-muted-foreground">Dont commissions restaurant : {fcfa(summary.restaurantCommission)}</p>}
        <p className="mt-3 text-sm">En attente : <b>{fcfa(admin ? summary.vivisPending : w?.pending ?? 0)}</b></p>
      </div>

      {admin && <div className="space-y-3 rounded-2xl border p-4">
        <button
          type="button"
          aria-expanded={adminPersonalWalletOpen}
          aria-controls="admin-personal-wallet-content"
          onClick={() => setAdminPersonalWalletOpen((open) => !open)}
          className="flex w-full flex-wrap items-start justify-between gap-2 text-left"
        >
          <span>
            <span className="block font-bold">Mon portefeuille personnel admin</span>
            <span className="mt-1 block text-xs text-muted-foreground">Séparé des recettes globales VIVIS; aucun crédit automatique.</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="text-xl font-extrabold text-primary">{fcfa(summary.adminPersonal.balance)}</span>
            <ChevronRight className={`size-4 shrink-0 transition-transform ${adminPersonalWalletOpen ? "rotate-90" : ""}`} aria-hidden="true" />
          </span>
        </button>
        <div id="admin-personal-wallet-content" hidden={!adminPersonalWalletOpen} className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input aria-label="Montant personnel" type="number" min="1" step="1" value={amountInput} onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Montant en F CFA" className="rounded-xl border bg-muted px-3 py-2 text-sm" />
            <input aria-label="Motif de l’écriture personnelle" value={reasonInput} onChange={(e) => setReasonInput(e.target.value)}
              maxLength={200} placeholder="Motif obligatoire" className="rounded-xl border bg-muted px-3 py-2 text-sm" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void addAdminEntry("credit")}>Ajouter un crédit</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void addAdminEntry("debit")}>Ajouter un débit</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void resetWallet("__ADMIN__", "mon portefeuille personnel")}>Réinitialiser mon solde</Button>
          </div>
          <h4 className="pt-2 text-sm font-semibold">Écritures personnelles</h4>
          {transactionHistory(summary.adminPersonal.transactions, "__ADMIN__")}
        </div>
      </div>}

      {admin && !w && <div className="space-y-2">
        <h3 className="font-bold">Livreurs ({summary.drivers.length})</h3>
        {summary.drivers.length === 0 && <p className="text-sm text-muted-foreground">Aucun livreur pour l’instant.</p>}
        {summary.drivers.map((d) => <Button key={d.code} variant="outline" className="h-auto w-full justify-between gap-2 whitespace-normal p-3 text-left" onClick={() => setSelected(d.code)}>
          <span className="min-w-0 flex-1"><span className="heading-gradient block break-words font-bold">{d.name}</span><span className="block text-xs text-muted-foreground">{d.paid} payée(s){!d.active ? " · Inactif / ancien" : ""}</span><span className="mt-2 block text-xs">Portefeuille livreur : <b>{fcfa(d.earnings)}</b></span><span className="block text-xs text-primary">Part VIVIS : <b>{fcfa(d.vivis)}</b></span></span><ChevronRight className="size-4 shrink-0" />
        </Button>)}
      </div>}
      {w && <>
        {admin && <>
          <Button variant="ghost" size="sm" onClick={() => setSelected(null)}><ChevronLeft className="size-4" />Tous les livreurs</Button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="break-words text-lg font-bold">{w.name}</h3>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void resetWallet(w.code, `le portefeuille de ${w.name}`)}>Réinitialiser le solde</Button>
          </div>
          <dl className="grid grid-cols-2 gap-3 border-b pb-4 text-sm">
            <div><dt className="text-muted-foreground">Portefeuille livreur</dt><dd className="font-bold">{fcfa(w.earnings)}</dd></div>
            <div><dt className="text-muted-foreground">Part VIVIS créditée</dt><dd className="font-bold text-primary">{fcfa(w.vivis)}</dd></div>
            <div><dt className="text-muted-foreground">Livraison en attente</dt><dd className="font-bold">{fcfa(w.pending)}</dd></div>
            <div><dt className="text-muted-foreground">VIVIS en attente</dt><dd className="font-bold">{fcfa(w.vivisPending)}</dd></div>
          </dl>
        </>}
        <h3 className="font-bold">Historique des crédits</h3>
        <p className="text-xs text-muted-foreground">Les corrections s’ajoutent au solde; les commandes et écritures d’origine ne sont jamais effacées.</p>
        {transactionHistory(w.transactions, w.code)}
      </>}
    </>}
  </AccordionSection></ManagementMenuGrid>;
}
