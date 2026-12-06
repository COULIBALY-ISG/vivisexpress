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
    cardTitle: "Restaurants",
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
    shape:
      "M22 96 C23 75 36 58 57 48 C76 39 96 36 115 35 C137 33 151 40 167 52 C184 65 192 79 199 97 C207 117 201 134 185 146 C170 158 151 160 132 164 C112 168 94 158 78 153 C60 147 47 150 36 138 C25 126 19 111 22 96Z",
    browse: true,
  },
  {
    title: "Envoi de colis",
    cardTitle: "Envoi de colis",
    description: "Confiez vos petits colis à notre réseau de livreurs locaux.",
    details:
      "Organisez le transport d’un colis entre un point de départ et une adresse de livraison à Korhogo, avec les contacts nécessaires à la prise en charge.",
    points: [
      "Renseigner le colis à transporter",
      "Préciser les adresses de départ et d’arrivée",
      "Ajouter les contacts de prise en charge et de réception",
    ],
    emoji: "📦",
    action: "Envoyer un colis",
    color: "emerald",
    shape:
      "M24 79 C28 57 48 45 71 43 C94 41 110 50 129 44 C150 37 176 39 192 56 C204 70 202 88 193 101 C184 115 186 127 194 141 C205 161 193 177 170 181 C147 185 127 174 108 174 C87 174 70 184 51 175 C33 166 33 151 42 138 C52 123 31 118 26 106 C22 97 21 88 24 79Z",
    browse: false,
  },
  {
    title: "Courses & provisions",
    cardTitle: "Courses & provisions",
    description: "Faites-vous livrer les produits et provisions disponibles près de chez vous.",
    details:
      "Le service vous permet de demander des produits et provisions. Indiquez ce qu’il vous faut et le lieu de livraison pour organiser votre course.",
    points: [
      "Préciser les produits souhaités",
      "Indiquer votre adresse ou votre position",
      "Suivre l’avancement après connexion",
    ],
    emoji: "🛒",
    action: "Accéder au service",
    color: "amber",
    shape:
      "M25 87 C21 69 31 53 47 50 C61 48 66 36 80 31 C98 24 111 37 124 43 C139 49 150 29 165 25 C183 21 196 33 196 51 C196 68 185 76 189 92 C192 108 209 117 205 134 C201 151 184 157 168 160 C150 163 142 179 124 178 C105 177 95 164 78 166 C59 168 42 162 37 146 C33 131 44 117 37 102 C32 92 27 91 25 87Z",
    browse: false,
  },
  {
    title: "Livraison & suivi",
    cardTitle: "Livraison & suivi",
    description: "Retrouvez vos commandes et suivez leur progression dans l'application.",
    details:
      "Connectez-vous avec votre code VIVIS pour retrouver les commandes associées à votre compte et consulter leur état au fil de la livraison.",
    points: [
      "Accéder à votre historique de commandes",
      "Consulter l’état de vos livraisons",
      "Retrouver les informations utiles à votre commande",
    ],
    emoji: "🚚",
    action: "Se connecter",
    color: "rose",
    shape:
      "M22 103 C24 83 36 69 51 64 C63 60 70 44 83 40 C99 35 115 50 131 47 C150 43 157 20 176 15 C195 10 213 19 215 39 C217 58 203 70 207 88 C211 105 220 115 216 133 C212 151 197 160 179 162 C159 164 147 178 127 178 C107 178 92 166 75 164 C54 161 37 154 29 137 C24 127 20 114 22 103Z",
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
      <div className="public-services-layout">
        <div className="public-services-brand" aria-hidden="true">
          <svg viewBox="0 0 360 180" focusable="false">
            <path d="M25 93 C17 77 30 57 49 48 C67 39 66 24 87 20 C111 15 133 35 154 33 C180 31 191 12 217 10 C242 8 255 26 270 40 C286 54 302 43 319 53 C341 65 346 84 334 103 C324 119 334 137 315 151 C294 165 267 155 244 157 C216 160 203 172 177 167 C151 162 140 174 114 169 C91 165 75 171 55 158 C39 148 35 128 25 114 C19 105 20 99 25 93Z" />
            <path className="public-service-blob__orbit" pathLength={100} d="M25 93 C17 77 30 57 49 48 C67 39 66 24 87 20 C111 15 133 35 154 33 C180 31 191 12 217 10 C242 8 255 26 270 40 C286 54 302 43 319 53 C341 65 346 84 334 103 C324 119 334 137 315 151 C294 165 267 155 244 157 C216 160 203 172 177 167 C151 162 140 174 114 169 C91 165 75 171 55 158 C39 148 35 128 25 114 C19 105 20 99 25 93Z" />
          </svg>
          <span>VIVIS</span>
        </div>
        <div className="public-services-orbit" role="group" aria-label="Services VIVIS">
          {services.map((service) => {
            const { title, cardTitle, description, emoji, action, color, shape } = service;
            return (
              <button
                key={title}
                type="button"
                onClick={() => setSelectedService(service)}
                aria-haspopup="dialog"
                aria-label={title}
                aria-describedby={`service-description-${color}`}
                className="public-service-card group flex flex-col items-center justify-center gap-1 text-center transition-transform hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                data-service-color={color}
              >
                <svg
                  className="public-service-blob"
                  viewBox="0 0 220 190"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d={shape} />
                  <path className="public-service-blob__orbit" d={shape} pathLength={100} />
                </svg>
                <span className="public-service-icon flex items-center justify-center">
                  <span className="text-[2.4rem] leading-none" aria-hidden="true">
                    {emoji}
                  </span>
                </span>
                <span className="max-w-[9rem] text-base font-bold leading-tight text-foreground sm:text-lg">
                  {cardTitle}
                </span>
                <span id={`service-description-${color}`} className="sr-only">
                  {description}
                </span>
              </button>
            );
          })}
        </div>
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
              <Button onClick={continueToService} className="group">
                {selectedService.action}
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="ml-1 transition-transform group-hover:translate-x-1"
                />
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
