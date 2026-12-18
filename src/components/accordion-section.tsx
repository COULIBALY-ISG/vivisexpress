import { Children, createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type AccordionState = {
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

export type ManagementMenuTone = "codes" | "payments" | "settings" | "clients" | "finance" | "orders" | "creation";

const AccordionContext = createContext<AccordionState | null>(null);
type ManagementMenuGridState = { insideGrid: boolean; singleItem: boolean };
const ManagementMenuGridContext = createContext<ManagementMenuGridState>({ insideGrid: false, singleItem: false });

export function AccordionGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <AccordionContext.Provider value={{ openId, setOpenId }}>{children}</AccordionContext.Provider>;
}

export function ManagementMenuGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  const itemCount = Children.toArray(children).length;
  const layoutClass = itemCount === 2 ? "management-menu-grid--pair" : itemCount >= 3 ? "management-menu-grid--many" : "management-menu-grid--single";
  return (
    <ManagementMenuGridContext.Provider value={{ insideGrid: true, singleItem: itemCount === 1 }}>
      <div className={`management-menu-grid ${layoutClass} ${className}`.trim()}>{children}</div>
    </ManagementMenuGridContext.Provider>
  );
}

export function AccordionSection({
  title,
  children,
  className = "rounded-2xl border bg-card p-4",
  headerClassName = "",
  contentClassName = "pt-3",
  id,
  leading,
  managementTone,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  id?: string;
  leading?: ReactNode;
  managementTone?: ManagementMenuTone;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const parent = useContext(AccordionContext);
  const menuGrid = useContext(ManagementMenuGridContext);
  const panelId = useId();
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const defaultOpenRequested = useRef(false);
  const [childOpenId, setChildOpenId] = useState<string | null>(null);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : parent ? parent.openId === panelId : localOpen;

  useEffect(() => {
    if (!defaultOpen || !parent || defaultOpenRequested.current) return;
    defaultOpenRequested.current = true;
    parent.setOpenId(panelId);
  }, [defaultOpen, parent, panelId]);

  const setSectionOpen = (nextOpen: boolean) => {
    if (onOpenChange) onOpenChange(nextOpen);
    else if (isControlled) return;
    else if (parent) parent.setOpenId(nextOpen ? panelId : null);
    else setLocalOpen(nextOpen);
  };
  const toggle = () => setSectionOpen(!open);

  const renderContent = () => (
    <AccordionContext.Provider value={{ openId: childOpenId, setOpenId: setChildOpenId }}>
      <ManagementMenuGridContext.Provider value={{ insideGrid: false, singleItem: false }}>
        {children}
      </ManagementMenuGridContext.Provider>
    </AccordionContext.Provider>
  );

  if (managementTone && (!menuGrid.insideGrid || menuGrid.singleItem)) {
    return (
      <section id={id} className="management-menu-static">
        <div className="management-menu-static-heading">
          {leading && <span className="management-menu-icon-wrap">{leading}</span>}
          <h2>{title}</h2>
        </div>
        <div className={`management-menu-static-content ${contentClassName}`.trim()}>{renderContent()}</div>
      </section>
    );
  }

  if (managementTone && menuGrid.insideGrid) {
    return (
      <Dialog open={open} onOpenChange={setSectionOpen}>
        <section id={id} data-management-menu="true" data-active={String(open)} className="management-menu-item">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={toggle}
            data-tone={managementTone}
            className={`management-menu-tile ${open ? "active" : ""} ${headerClassName}`}
          >
            {leading && <span className="management-menu-icon-wrap">{leading}</span>}
            <span className="management-menu-label">{title}</span>
            <ChevronRight className="management-menu-action-icon" aria-hidden="true" />
          </button>
        </section>
        <DialogContent className="max-h-[92dvh] w-[min(calc(100vw-1rem),56rem)] max-w-[56rem] overflow-y-auto rounded-3xl border border-border bg-background p-4 sm:p-6">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className={contentClassName}>{renderContent()}</div>
        </DialogContent>
      </Dialog>
    );
  }

  const section = (
    <section id={id} data-management-menu={managementTone ? "true" : undefined} data-active={managementTone ? String(open) : undefined} className={managementTone ? "management-menu-item" : className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${panelId}-content`}
        onClick={toggle}
        data-tone={managementTone}
        className={`${managementTone ? `management-menu-tile ${open ? "active" : ""}` : "flex min-h-10 w-full items-center justify-between gap-3 text-left font-bold"} ${headerClassName}`}
      >
        {leading && <span className="management-menu-icon-wrap">{leading}</span>}
        <span className="management-menu-label">{title}</span>
        <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id={`${panelId}-content`} hidden={!open} className={managementTone ? `management-menu-content ${contentClassName}` : contentClassName}>
        {renderContent()}
      </div>
    </section>
  );

  return section;
}
