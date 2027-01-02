import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { RotatingFoodImage } from "@/components/rotating-food-image";
import { DEFAULT_PUBLIC_HERO_SETTINGS, getPublicHeroSettings, type PublicHeroSettings } from "@/lib/public-hero.functions";

type PublicHomeHeroProps = {
  onSignup: () => void;
  onCodeLogin: () => void;
  browseRestaurants: () => void;
};

export function PublicHomeHero({ onSignup, onCodeLogin, browseRestaurants }: PublicHomeHeroProps) {
  const loadSettings = useServerFn(getPublicHeroSettings);
  const [settings, setSettings] = useState<PublicHeroSettings>(DEFAULT_PUBLIC_HERO_SETTINGS);

  useEffect(() => {
    let active = true;
    void loadSettings()
      .then((loaded) => { if (active) setSettings(loaded); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [loadSettings]);

  return (
    <section className="public-home-hero overflow-hidden rounded-[2rem] border border-border bg-card px-5 py-8 text-foreground shadow-soft sm:px-10 sm:py-14">
      <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] opacity-90">
        <span aria-hidden className="public-hero-dot size-2 rounded-full bg-accent" />
        {settings.eyebrow}
      </p>
      <div className="mt-4 grid gap-8 md:grid-cols-[1.4fr_0.6fr] md:items-end">
        <div className="min-w-0">
          <h1 className="min-h-[2.4em] max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">
            <span className="heading-gradient hero-slogan">{settings.headline}</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/90 sm:text-lg">{settings.description}</p>
          {settings.availabilityText && <p className="mt-3 text-sm font-bold text-primary">{settings.availabilityText}</p>}
          <div className="mt-7 grid w-full grid-cols-1 gap-3 sm:flex sm:w-auto sm:flex-wrap">
            <Button variant="secondary" className="min-h-12 w-full justify-center sm:w-auto" onClick={browseRestaurants}>{settings.primaryCtaLabel}</Button>
            {settings.secondaryCtaLabel && <Button className="min-h-12 w-full justify-center sm:w-auto" onClick={onSignup}>{settings.secondaryCtaLabel}</Button>}
            <Button variant="outline" className="min-h-12 w-full justify-center sm:w-auto" onClick={onCodeLogin}>J’ai un code VIVIS</Button>
          </div>
        </div>
        <div className="hero-burger-panel relative isolate flex min-h-[15rem] items-center justify-center sm:min-h-[17rem]">
          <span aria-hidden="true" className="absolute left-1/2 top-1/2 z-0 size-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/15 blur-2xl sm:size-64" />
          <RotatingFoodImage images={settings.imageUrls} />
          {settings.imageBadge && <p className="absolute left-[8%] top-[10%] z-20 inline-flex max-w-[84%] items-center rounded-full border border-white/10 bg-black/75 px-3 py-1 text-xs font-bold text-white shadow-lg backdrop-blur-md">{settings.imageBadge}</p>}
        </div>
      </div>
    </section>
  );
}
