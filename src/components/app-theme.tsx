import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Palette, Sun } from "lucide-react";

type AppTheme = "classic" | "night-delivery" | "terracotta";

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
    const initialTheme: AppTheme = savedTheme === "night-delivery" || savedTheme === "terracotta"
      ? savedTheme
      : "classic";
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
    setTheme((current) => current === "classic"
      ? "night-delivery"
      : current === "night-delivery"
        ? "terracotta"
        : "classic");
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
  const nextTheme = theme === "classic" ? "night-delivery" : theme === "night-delivery" ? "terracotta" : "classic";
  const nextThemeLabel = {
    classic: "le thème classique",
    "night-delivery": "le thème sombre livraison",
    terracotta: "le thème terracotta",
  }[nextTheme];
  const Icon = nextTheme === "night-delivery" ? Moon : nextTheme === "terracotta" ? Palette : Sun;

  return (
    <button
      type="button"
      aria-label={`Activer ${nextThemeLabel}`}
      title={`Activer ${nextThemeLabel}`}
      onClick={toggleTheme}
      className={`theme-toggle ${onHero ? "theme-toggle-hero" : ""}`}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
