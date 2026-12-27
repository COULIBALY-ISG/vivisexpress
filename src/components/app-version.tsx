import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

declare global {
  const __APP_VERSION__: string;
  const __APP_BUILD_ID__: string;
  const __APP_BUILD_DATE__: string;
}

type VersionManifest = {
  version?: string;
  buildId?: string;
  buildDate?: string;
};

const formattedBuildDate = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Africa/Abidjan",
  dateStyle: "short",
  timeStyle: "short",
}).format(new Date(__APP_BUILD_DATE__));

async function copySupportDetails() {
  const details = `VIVIS v${__APP_VERSION__} · ${__APP_BUILD_DATE__} · ${navigator.userAgent}`;
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(details);
    return;
  }

  const input = document.createElement("textarea");
  input.value = details;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();
  if (!copied) throw new Error("Copie impossible sur cet appareil.");
}

export function AppVersionFooter({ className = "", onHero = false }: { className?: string; onHero?: boolean }) {
  const [checking, setChecking] = useState(false);
  const textTone = onHero
    ? "text-white hover:text-white focus-visible:ring-white"
    : "text-muted-foreground hover:text-foreground focus-visible:ring-primary";
  const textSize = onHero ? "text-sm font-medium leading-snug" : "text-xs";

  const copyVersion = async () => {
    try {
      await copySupportDetails();
      toast.success("Version copiée");
    } catch {
      toast.error("Impossible de copier les informations de version.");
    }
  };

  const checkForUpdates = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const response = await fetch(`/version.json?check=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      });
      if (!response.ok) throw new Error("Manifeste de version indisponible.");
      const manifest = await response.json() as VersionManifest;
      const hasUpdate = manifest.version !== `v${__APP_VERSION__}`
        || manifest.buildId !== __APP_BUILD_ID__
        || manifest.buildDate !== __APP_BUILD_DATE__;

      if (!hasUpdate) {
        toast.info("Votre application est à jour.");
        return;
      }

      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all(registrations.map((registration) => registration.update().catch(() => undefined)));
      }

      toast.success("Mise à jour disponible. Actualisation de l’application…");
      window.setTimeout(() => {
        const refreshedUrl = new URL(window.location.href);
        refreshedUrl.searchParams.set("__vivis_refresh", String(Date.now()));
        window.location.replace(refreshedUrl.toString());
      }, 500);
    } catch {
      toast.error("Vérification des mises à jour impossible. Réessayez avec une connexion stable.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <footer className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center ${className}`}>
      <button
        type="button"
        onClick={() => void copyVersion()}
        title={`Copier les informations de support · ${formattedBuildDate}`}
        aria-label="Copier les informations de version pour l’assistance"
        className={`min-h-11 max-w-full rounded-full px-2 ${textSize} ${textTone} transition-colors focus-visible:outline-none focus-visible:ring-2`}
      >
        VIVIS • Version v{__APP_VERSION__} · {formattedBuildDate}
      </button>
      <button
        type="button"
        onClick={() => void checkForUpdates()}
        disabled={checking}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 ${textSize} ${textTone} transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60`}
      >
        <RefreshCw aria-hidden="true" className={`size-3.5 ${checking ? "animate-spin" : ""}`} />
        {checking ? "Vérification…" : "Vérifier les mises à jour"}
      </button>
    </footer>
  );
}
