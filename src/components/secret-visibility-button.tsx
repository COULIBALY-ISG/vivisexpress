import { Eye, EyeOff } from "lucide-react";

export function SecretVisibilityButton({
  visible,
  onToggle,
  label,
  className = "",
}: {
  visible: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={`${visible ? "Masquer" : "Afficher"} ${label}`}
      aria-pressed={visible}
      onClick={onToggle}
      className={`grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
    >
      {visible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
    </button>
  );
}
