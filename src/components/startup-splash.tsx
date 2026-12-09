import vivisLogo from "@/assets/vivis-logo.png";

export function StartupSplash() {
  return (
    <main className="startup-splash" role="status" aria-live="polite" aria-busy="true">
      <div className="startup-splash-brand">
        <div className="startup-splash-mark">
          <img src={vivisLogo} alt="VIVIS" />
        </div>
        <p className="startup-splash-tagline">Services de livraison</p>
      </div>
      <div className="startup-splash-spinner" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => <span key={index} className="startup-splash-dot" />)}
      </div>
      <span className="sr-only">Démarrage de VIVIS…</span>
    </main>
  );
}
