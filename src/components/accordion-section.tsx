import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

type AccordionState = {
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

const AccordionContext = createContext<AccordionState | null>(null);

export function AccordionGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <AccordionContext.Provider value={{ openId, setOpenId }}>{children}</AccordionContext.Provider>;
}

export function AccordionSection({
  title,
  children,
  className = "rounded-2xl border bg-card p-4",
  headerClassName = "",
  contentClassName = "pt-3",
  id,
  leading,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  id?: string;
  leading?: ReactNode;
}) {
  const parent = useContext(AccordionContext);
  const panelId = useId();
  const [localOpen, setLocalOpen] = useState(false);
  const [childOpenId, setChildOpenId] = useState<string | null>(null);
  const open = parent ? parent.openId === panelId : localOpen;

  const toggle = () => {
    if (parent) parent.setOpenId(open ? null : panelId);
    else setLocalOpen((current) => !current);
  };

  return (
    <section id={id} className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${panelId}-content`}
        onClick={toggle}
        className={`flex min-h-10 w-full items-center justify-between gap-3 text-left font-bold ${headerClassName}`}
      >
        {leading && <span className="flex shrink-0 items-center text-primary">{leading}</span>}
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id={`${panelId}-content`} hidden={!open} className={contentClassName}>
        <AccordionContext.Provider value={{ openId: childOpenId, setOpenId: setChildOpenId }}>
          {children}
        </AccordionContext.Provider>
      </div>
    </section>
  );
}
