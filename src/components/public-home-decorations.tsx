import {
  Apple,
  Bike,
  ChefHat,
  Coffee,
  CookingPot,
  MapPin,
  Package,
  Pizza,
  Sandwich,
  ShoppingBag,
  ShoppingBasket,
  Soup,
  Truck,
  Utensils,
} from "lucide-react";
import { DeliveryIllustration } from "@/components/delivery-illustration";

const decorativeIcons = [
  {
    className: "public-home-motif public-home-motif-bag",
    icon: ShoppingBag,
    label: "Sac de livraison",
  },
  { className: "public-home-motif public-home-motif-pizza", icon: Pizza, label: "Repas" },
  { className: "public-home-motif public-home-motif-package", icon: Package, label: "Colis" },
  { className: "public-home-motif public-home-motif-coffee", icon: Coffee, label: "Boisson" },
  { className: "public-home-motif public-home-motif-soup", icon: Soup, label: "Plat" },
  { className: "public-home-motif public-home-motif-utensils", icon: Utensils, label: "Couverts" },
  {
    className: "public-home-motif public-home-motif-location",
    icon: MapPin,
    label: "Livraison locale",
  },
  { className: "public-home-motif public-home-motif-bike", icon: Bike, label: "Vélo de livraison" },
  { className: "public-home-motif public-home-motif-chef", icon: ChefHat, label: "Cuisine" },
  { className: "public-home-motif public-home-motif-sandwich", icon: Sandwich, label: "Sandwich" },
  {
    className: "public-home-motif public-home-motif-cooking-pot",
    icon: CookingPot,
    label: "Plat cuisiné",
  },
  {
    className: "public-home-motif public-home-motif-basket",
    icon: ShoppingBasket,
    label: "Panier de courses",
  },
  { className: "public-home-motif public-home-motif-apple", icon: Apple, label: "Produits frais" },
  { className: "public-home-motif public-home-motif-truck", icon: Truck, label: "Livraison" },
];

const foodStickers = [
  {
    emoji: "🍔",
    side: "left",
    top: "16rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-9deg",
  },
  { emoji: "🍕", side: "right", top: "17rem", offset: "-0.8rem", angle: "8deg" },
  { emoji: "🍜", side: "left", top: "36rem", offset: "-0.8rem", angle: "7deg" },
  {
    emoji: "🍖",
    side: "right",
    top: "32rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-8deg",
  },
  {
    emoji: "🥬",
    side: "left",
    top: "54rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "10deg",
  },
  { emoji: "🍰", side: "right", top: "49rem", offset: "-0.8rem", angle: "-7deg" },
  { emoji: "🍺", side: "left", top: "80rem", offset: "-0.8rem", angle: "-8deg" },
  {
    emoji: "🍞",
    side: "right",
    top: "68rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "9deg",
  },
  {
    emoji: "🥐",
    side: "left",
    top: "90rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-7deg",
  },
  { emoji: "🥞", side: "right", top: "75rem", offset: "-0.8rem", angle: "8deg" },
  { emoji: "🧀", side: "left", top: "120rem", offset: "-0.8rem", angle: "9deg" },
  {
    emoji: "🍟",
    side: "right",
    top: "108rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-9deg",
  },
  {
    emoji: "🥪",
    side: "left",
    top: "138rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "7deg",
  },
  { emoji: "🌮", side: "right", top: "120rem", offset: "-0.8rem", angle: "-8deg" },
  { emoji: "🍲", side: "left", top: "160rem", offset: "-0.8rem", angle: "-9deg" },
  {
    emoji: "🥗",
    side: "right",
    top: "143rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "8deg",
  },
  {
    emoji: "🍱",
    side: "left",
    top: "180rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-7deg",
  },
  { emoji: "🍚", side: "right", top: "160rem", offset: "-0.8rem", angle: "9deg" },
  { emoji: "🍝", side: "left", top: "200rem", offset: "-0.8rem", angle: "8deg" },
  {
    emoji: "🍣",
    side: "right",
    top: "178rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "-8deg",
  },
  {
    emoji: "🍨",
    side: "left",
    top: "220rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "7deg",
  },
  { emoji: "🍪", side: "right", top: "198rem", offset: "-0.8rem", angle: "-9deg" },
  { emoji: "🧃", side: "left", top: "240rem", offset: "-0.8rem", angle: "-8deg" },
  {
    emoji: "🥮",
    side: "right",
    top: "218rem",
    offset: "max(0px, calc((100% - 1320px) / 2 - 66px))",
    angle: "8deg",
  },
] as const;

export function PublicHomeDecorations() {
  return (
    <div className="public-home-decoration-layer" aria-hidden="true">
      <div className="public-home-courier">
        <DeliveryIllustration className="size-full" />
      </div>
      {decorativeIcons.map(({ className, icon: Icon, label }) => (
        <span key={className} className={className} aria-label={label}>
          <Icon aria-hidden="true" />
        </span>
      ))}
      <div className="public-home-food-layer">
        {foodStickers.map(({ emoji, side, top, offset, angle }) => (
          <span
            key={emoji}
            className="public-home-food-sticker"
            style={{
              top,
              left: side === "left" ? offset : undefined,
              right: side === "right" ? offset : undefined,
              transform: `rotate(${angle})`,
            }}
          >
            {emoji}
          </span>
        ))}
      </div>
    </div>
  );
}
