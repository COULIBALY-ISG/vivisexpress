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
        <div className="hero-burger-panel relative isolate min-h-[15rem] overflow-hidden rounded-3xl p-5 text-white shadow-sm sm:min-h-[17rem]">
          <RotatingFoodImage images={settings.imageUrls} />
          {settings.imageBadge && <p className="relative z-10 inline-flex max-w-full rounded-full bg-black/65 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.12em] text-white shadow-sm backdrop-blur-sm">{settings.imageBadge}</p>}
        </div>
      </div>
    </section>
  );
}
