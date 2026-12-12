import { useEffect, useState } from "react";

const foodImages = ["/burger.jpeg", "/tacos-crispy.jpeg", "/poulet-pane.jpeg", "/steak-cuit.jpeg"];

export function RotatingFoodImage() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const intervalId = window.setInterval(() => {
      setActiveIndex((currentIndex) => (currentIndex + 1) % foodImages.length);
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div className="hero-burger-image-frame" aria-hidden="true">
      <img
        key={foodImages[activeIndex]}
        src={foodImages[activeIndex]}
        alt=""
        loading="eager"
        decoding="async"
        fetchPriority={activeIndex === 0 ? "high" : "auto"}
        className="hero-food-image size-full object-cover"
        data-active="true"
      />
    </div>
  );
}
