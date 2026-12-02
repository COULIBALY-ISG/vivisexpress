import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const services = [
  {
    title: "Restaurants & maquis",
    description: "Parcourez les menus des restaurants de Korhogo et choisissez vos plats.",
    details:
      "Découvrez les restaurants et maquis de Korhogo, consultez leurs informations et explorez les plats proposés avant de vous connecter.",
    points: [
      "Parcourir les restaurants disponibles",
      "Consulter leurs menus et informations",
      "Se connecter pour passer et suivre une commande",
    ],
    emoji: "🍔",
    action: "Voir les restaurants",
    color: "orange",
    browse: true,
  },
  {
    title: "Courses & provisions",
    description: "Faites-vous livrer les produits et provisions disponibles près de chez vous.",
    details:
      "Le service vous permet de demander des produits et provisions. Indiquez ce qu’il vous faut et le lieu de livraison pour organiser votre course.",
    points: [
      "Préciser les produits souhaités",
      "Indiquer votre adresse ou votre position",
      "Suivre l’avancement après connexion",
    ],
    emoji: "🥬",
    action: "Accéder au service",
    color: "amber",
    browse: false,
  },
  {
    title: "Envoi de colis",
    description: "Confiez vos petits colis à notre réseau de livreurs locaux.",
    details:
      "Organisez le transport d’un colis entre un point de départ et une adresse de livraison à Korhogo, avec les contacts nécessaires à la prise en charge.",
    points: [
      "Renseigner le colis à transporter",
      "Préciser les adresses de départ et d’arrivée",
      "Ajouter les contacts de prise en charge et de réception",
    ],
    emoji: "🍱",
    action: "Envoyer un colis",
    color: "emerald",
    browse: false,
  },
  {
    title: "Livraison & suivi",
    description: "Retrouvez vos commandes et suivez leur progression dans l'application.",
    details:
      "Connectez-vous avec votre code VIVIS pour retrouver les commandes associées à votre compte et consulter leur état au fil de la livraison.",
    points: [
      "Accéder à votre historique de commandes",
      "Consulter l’état de vos livraisons",
      "Retrouver les informations utiles à votre commande",
    ],
    emoji: "🍕",
    action: "Se connecter",
    color: "rose",
    browse: false,
  },
] as const;

export function PublicServices({
  onBrowseRestaurants,
  onLogin,
}: {
  onBrowseRestaurants: () => void;
  onLogin: () => void;
}) {
  const [selectedService, setSelectedService] = useState<(typeof services)[number] | null>(null);

  const continueToService = () => {
    if (!selectedService) return;
    const browseRestaurants = selectedService.browse;
    setSelectedService(null);
    if (browseRestaurants) onBrowseRestaurants();
    else onLogin();
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {services.map((service) => {
          const { title, description, emoji, action, color } = service;
          return (
            <button
              key={title}
              type="button"
              onClick={() => setSelectedService(service)}
              aria-haspopup="dialog"
              className="public-service-card group flex h-full flex-col rounded-[2.5rem] border border-t-4 p-5 text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              data-service-color={color}
            >
              <span className="public-service-icon flex size-12 items-center justify-center rounded-full">
                <span className="text-[1.65rem] leading-none" aria-hidden="true">
                  {emoji}
                </span>
              </span>
              <span className="mt-4 text-lg font-bold text-foreground">{title}</span>
              <span className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                {description}
              </span>
              <span className="mt-5 flex w-full items-center justify-between border-t border-border/70 pt-4 text-sm font-bold text-primary">
                {action}
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="transition-transform group-hover:translate-x-1"
                />
              </span>
            </button>
          );
        })}
      </div>

      <Dialog
        open={selectedService !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedService(null);
        }}
      >
        {selectedService && (
          <DialogContent className="rounded-3xl">
            <DialogHeader>
              <DialogTitle className="text-xl">{selectedService.title}</DialogTitle>
              <DialogDescription className="pt-2 leading-relaxed">
                {selectedService.details}
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-2 text-sm text-foreground">
              {selectedService.points.map((point) => (
                <li key={point} className="flex gap-2">
                  <span
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  {point}
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={continueToService}>{selectedService.action}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
