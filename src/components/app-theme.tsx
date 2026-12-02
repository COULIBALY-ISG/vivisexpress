import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";

type AppTheme = "classic" | "night-delivery";

type AppThemeContextValue = {
  theme: AppTheme;
  toggleTheme: () => void;
};

const THEME_STORAGE_KEY = "vivis-theme";
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<AppTheme>("classic");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const initialTheme = savedTheme === "night-delivery" ? savedTheme : "classic";
    document.documentElement.dataset["theme"] = initialTheme;
    setTheme(initialTheme);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset["theme"] = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [ready, theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === "classic" ? "night-delivery" : "classic"));
  };

  return (
    <AppThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const value = useContext(AppThemeContext);
  if (!value) throw new Error("useAppTheme doit être utilisé dans AppThemeProvider");
  return value;
}

export function ThemeToggle({ onHero = false }: { onHero?: boolean }) {
  const { theme, toggleTheme } = useAppTheme();
  const nextThemeLabel = theme === "classic" ? "le thème sombre livraison" : "le thème classique";
  const Icon = theme === "classic" ? Moon : Sun;

  return (
    <button
      type="button"
      aria-label={`Activer ${nextThemeLabel}`}
      title={`Activer ${nextThemeLabel}`}
      aria-pressed={theme === "night-delivery"}
      onClick={toggleTheme}
      className={`theme-toggle ${onHero ? "theme-toggle-hero" : ""}`}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
