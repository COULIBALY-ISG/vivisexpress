import { useEffect, useState } from "react";

const messages = [
  "Vos envies, vos courses, livrées simplement.",
  "Tout devant votre porte.",
] as const;

export function PublicHeroSlogan({ className }: { className: string }) {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMessageIndex((current) => (current + 1) % messages.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <h1
      className={`min-h-[3.6em] max-w-2xl text-3xl font-extrabold leading-tight sm:min-h-[2.4em] sm:text-5xl ${className}`}
    >
      <span key={messageIndex} className="heading-gradient hero-slogan">
        {messages[messageIndex]}
      </span>
    </h1>
  );
}
