import { useState } from "react";
import { KorhogoMap, type KorhogoMapMarker, type MapCoordinate } from "@/components/korhogo-map";
import type { Order } from "@/lib/vivis";

type OrderGpsCoordinates = Pick<
  Order,
  "address" | "lat" | "lng" | "gpsTrackingEnabled" | "driverLat" | "driverLng" | "driverLocationUpdatedAt" | "gpsTrack" | "restaurantName" | "restaurantLat" | "restaurantLng" | "rawStatus"
>;

type TrackPoint = { lat: number; lng: number; capturedAt: string };

function distanceMeters(a: TrackPoint, b: TrackPoint) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = radians(b.lat - a.lat);
  const lngDelta = radians(b.lng - a.lng);
  const arc = Math.sin(latDelta / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

export function OrderGpsMap({
  order,
  collapsible = false,
  forDriver = false,
}: {
  order: OrderGpsCoordinates;
  collapsible?: boolean;
  forDriver?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const origin: MapCoordinate | null = order.restaurantLat != null && order.restaurantLng != null
    ? { lat: order.restaurantLat, lng: order.restaurantLng }
    : null;
  const delivery: MapCoordinate | null = order.lat != null && order.lng != null
    ? { lat: order.lat, lng: order.lng }
    : null;
  const track: TrackPoint[] = order.gpsTrackingEnabled ? [...(order.gpsTrack ?? [])] : [];
  if (order.gpsTrackingEnabled && order.driverLat != null && order.driverLng != null) {
    const lastPoint = track[track.length - 1];
    if (!lastPoint || lastPoint.lat !== order.driverLat || lastPoint.lng !== order.driverLng) {
      track.push({
        lat: order.driverLat,
        lng: order.driverLng,
        capturedAt: order.driverLocationUpdatedAt ?? new Date().toISOString(),
      });
    }
  }
  const driverPosition = track.length ? track[track.length - 1]! : null;
  const goingToRestaurant = forDriver && order.rawStatus === "chauffeur_assigne";
  const target = goingToRestaurant ? origin : delivery;
  const route: MapCoordinate[] = [
    ...(goingToRestaurant
      ? [...(driverPosition ? [driverPosition] : []), ...(origin ? [origin] : [])]
      : [...(origin ? [origin] : []), ...track, ...(delivery ? [delivery] : [])]),
  ];
  const markers: KorhogoMapMarker[] = [
    ...(origin ? [{ id: "restaurant", position: origin, label: order.restaurantName || "Restaurant", kind: "restaurant" as const }] : []),
    ...(delivery ? [{ id: "delivery", position: delivery, label: order.address || "Adresse du client", kind: "client" as const }] : []),
    ...(driverPosition ? [{ id: "driver", position: driverPosition, label: "Position actuelle du livreur", kind: "driver" as const }] : []),
  ];

  if (!order.gpsTrackingEnabled && !origin && !delivery && !driverPosition) {
    return <p className="mt-2 text-xs text-muted-foreground">Les positions GPS du restaurant et de livraison ne sont pas renseignées.</p>;
  }

  const travelled = track.slice(1).reduce((total, point, index) => total + distanceMeters(track[index]!, point), 0);
  const updatedAt = order.driverLocationUpdatedAt ? new Date(order.driverLocationUpdatedAt) : null;
  const isStale = updatedAt ? Date.now() - updatedAt.getTime() > 90_000 : false;
  const destination = target;
  const navigationUrl = destination
    ? `https://www.google.com/maps/dir/?api=1&${driverPosition ? `origin=${driverPosition.lat},${driverPosition.lng}&` : ""}destination=${destination.lat},${destination.lng}&travelmode=two-wheeler`
    : null;

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {!order.gpsTrackingEnabled ? "Trajet indicatif · suivi GPS désactivé" : <>GPS livreur {updatedAt ? `à ${updatedAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "activé"}{isStale ? " · position ancienne" : driverPosition ? " · en direct" : " · première position attendue"}</>}
        </p>
        <div className="flex items-center gap-3">
          {forDriver && navigationUrl && <a href={navigationUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-full border border-primary/30 px-3 text-xs font-bold text-primary hover:bg-primary/10">Ouvrir l’itinéraire</a>}
          {collapsible && <button type="button" onClick={() => setExpanded((value) => !value)} className="min-h-9 text-xs font-semibold text-primary">{expanded ? "Masquer la carte" : "Afficher la carte"}</button>}
        </div>
      </div>
      {expanded && (
        <>
          <KorhogoMap markers={markers} route={route} height="18rem" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {origin && <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-[#e85a2a]" />Restaurant</span>}
            {driverPosition && <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-[#203c30]" />Livreur</span>}
            {delivery && <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-[#168a55]" />Adresse client</span>}
            {track.length > 1 && <span>{formatDistance(travelled)} suivis · {track.length} positions</span>}
            {forDriver && <span className="font-medium text-foreground">{goingToRestaurant ? "Prochaine étape : restaurant" : "Prochaine étape : client"}</span>}
          </div>
          {!delivery && <p className="text-xs text-muted-foreground">La position de livraison n’est pas définie sur la carte.</p>}
        </>
      )}
    </div>
  );
}
