import { useEffect, useState } from "react";

const defaultFoodImages = ["/burger.jpeg", "/tacos-crispy.jpeg", "/poulet-pane.jpeg", "/steak-cuit.jpeg"];

export function RotatingFoodImage({ images = defaultFoodImages }: { images?: string[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const foodImages = images.length ? images : defaultFoodImages;

  useEffect(() => {
    setActiveIndex(0);
  }, [images]);

  useEffect(() => {
    if (foodImages.length < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const intervalId = window.setInterval(() => {
      setActiveIndex((currentIndex) => (currentIndex + 1) % foodImages.length);
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [foodImages.length]);

  return (
    <div className="hero-burger-image-frame" aria-hidden="true">
      {foodImages.map((image, index) => (
        <img
          key={`${index}:${image}`}
          src={image}
          alt=""
          loading={index === 0 ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={index === 0 ? "high" : "auto"}
          className="hero-food-image size-full object-cover transition-opacity duration-500"
          data-active={activeIndex === index ? "true" : "false"}
        />
      ))}
    </div>
  );
}
