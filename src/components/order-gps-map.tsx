import { useState } from "react";
import type { Order } from "@/lib/vivis";

type OrderGpsCoordinates = Pick<
  Order,
  "address" | "lat" | "lng" | "gpsTrackingEnabled" | "driverLat" | "driverLng" | "driverLocationUpdatedAt" | "gpsTrack"
>;

type TrackPoint = { lat: number; lng: number; capturedAt: string };
type ScreenPoint = { x: number; y: number };

function distanceMeters(a: TrackPoint, b: TrackPoint) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = radians(b.lat - a.lat);
  const lngDelta = radians(b.lng - a.lng);
  const arc = Math.sin(latDelta / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function formatDistance(meters: number) {
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

export function OrderGpsMap({ order, collapsible = false }: { order: OrderGpsCoordinates; collapsible?: boolean }) {
  const [expanded, setExpanded] = useState(true);
  if (!order.gpsTrackingEnabled) {
    return <p className="mt-2 text-xs text-muted-foreground">Le partage GPS du livreur n’est pas activé.</p>;
  }
  if (order.driverLat == null || order.driverLng == null) {
    return <p className="mt-2 text-xs text-muted-foreground">Suivi GPS activé · en attente de la première position du livreur…</p>;
  }

  const track: TrackPoint[] = [...(order.gpsTrack ?? [])];
  const lastPoint = track[track.length - 1];
  if (!lastPoint || lastPoint.lat !== order.driverLat || lastPoint.lng !== order.driverLng) {
    track.push({
      lat: order.driverLat,
      lng: order.driverLng,
      capturedAt: order.driverLocationUpdatedAt ?? new Date().toISOString(),
    });
  }

  const destination = order.lat != null && order.lng != null
    ? { lat: order.lat, lng: order.lng }
    : null;
  const bounds = [...track.map(({ lat, lng }) => ({ lat, lng })), ...(destination ? [destination] : [])];
  const minLat = Math.min(...bounds.map((point) => point.lat));
  const maxLat = Math.max(...bounds.map((point) => point.lat));
  const minLng = Math.min(...bounds.map((point) => point.lng));
  const maxLng = Math.max(...bounds.map((point) => point.lng));
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const longitudeScale = Math.max(0.001, (maxLng - minLng) * Math.cos(centerLat * Math.PI / 180));
  const latitudeScale = Math.max(0.001, maxLat - minLat);
  const scale = Math.min(310 / longitudeScale, 150 / latitudeScale);
  const project = (lat: number, lng: number): ScreenPoint => ({
    x: 180 + (lng - centerLng) * Math.cos(centerLat * Math.PI / 180) * scale,
    y: 100 - (lat - centerLat) * scale,
  });
  const screenTrack = track.map((point) => project(point.lat, point.lng));
  const current = screenTrack[screenTrack.length - 1]!;
  const start = screenTrack[0]!;
  const destinationScreen = destination ? project(destination.lat, destination.lng) : null;
  const path = screenTrack.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const travelled = track.slice(1).reduce((total, point, index) => total + distanceMeters(track[index]!, point), 0);
  const updatedAt = order.driverLocationUpdatedAt ? new Date(order.driverLocationUpdatedAt) : null;
  const isStale = updatedAt ? Date.now() - updatedAt.getTime() > 90_000 : false;
  const firstAt = track[0]?.capturedAt ? new Date(track[0].capturedAt) : null;
  const durationMinutes = firstAt && updatedAt
    ? Math.max(1, Math.round((updatedAt.getTime() - firstAt.getTime()) / 60_000))
    : null;

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Position du livreur {updatedAt ? `à ${updatedAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "reçue"}
          {isStale ? " · position ancienne" : " · mise à jour en direct"}
        </p>
        {collapsible && <button type="button" onClick={() => setExpanded((value) => !value)} className="text-xs font-semibold text-primary">{expanded ? "Masquer le trajet" : "Afficher le trajet"}</button>}
      </div>
      {expanded && (
        <>
          <div className="overflow-hidden rounded-xl border bg-muted">
            <svg
              viewBox="0 0 360 200"
              role="img"
              aria-label="Trajet GPS parcouru par le livreur et adresse de livraison"
              className="vivis-order-gps-map h-64 w-full sm:h-80"
            >
              <rect width="360" height="200" fill="var(--muted)" />
              <path d="M0 50H360 M0 100H360 M0 150H360 M60 0V200 M120 0V200 M180 0V200 M240 0V200 M300 0V200" stroke="var(--background)" strokeWidth="1.5" opacity="0.85" />
              {destinationScreen && (
                <line x1={current.x} y1={current.y} x2={destinationScreen.x} y2={destinationScreen.y} stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 5" opacity="0.6" />
              )}
              {screenTrack.length > 1 && <polyline points={path} fill="none" stroke="var(--primary)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
              {screenTrack.length > 1 && <circle cx={start.x} cy={start.y} r="5" fill="var(--background)" stroke="var(--primary)" strokeWidth="3" />}
              {destinationScreen && <circle cx={destinationScreen.x} cy={destinationScreen.y} r="9" fill="var(--destructive)" stroke="var(--background)" strokeWidth="3" />}
              <circle cx={current.x} cy={current.y} r="11" fill="var(--primary)" stroke="var(--background)" strokeWidth="4" />
              <text x={Math.min(328, current.x + 13)} y={Math.max(16, current.y - 12)} fontSize="10" fontWeight="700" fill="var(--foreground)">Livreur</text>
              {destinationScreen && <text x={Math.min(315, destinationScreen.x + 12)} y={Math.max(16, destinationScreen.y - 12)} fontSize="10" fontWeight="700" fill="var(--foreground)">Livraison</text>}
            </svg>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-primary" />Trajet GPS parcouru</span>
            {destination && <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-destructive" />Adresse de livraison</span>}
            <span>{formatDistance(travelled)} suivis · {track.length} positions{durationMinutes ? ` · ${durationMinutes} min` : ""}</span>
          </div>
          {!destination && <p className="text-xs text-muted-foreground">La position de livraison n’est pas définie sur la carte. Le trajet GPS du livreur reste visible.</p>}
          {order.address && <p className="text-xs font-medium text-foreground">Livraison : {order.address}</p>}
        </>
      )}
    </div>
  );
}
