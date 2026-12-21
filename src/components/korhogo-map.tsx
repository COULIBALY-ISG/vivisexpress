import { lazy, Suspense, useEffect, useState } from "react";

export type MapCoordinate = { lat: number; lng: number };
export type KorhogoMapMarker = {
  id: string;
  position: MapCoordinate;
  label: string;
  kind: "restaurant" | "client" | "driver" | "order";
  draggable?: boolean;
};

const LeafletMap = lazy(() => import("./korhogo-leaflet-client").then((module) => ({ default: module.KorhogoLeafletClient })));

export function KorhogoMap({
  markers = [],
  route = [],
  height = "16rem",
  onMapClick,
  onMarkerDragEnd,
  className = "",
}: {
  markers?: KorhogoMapMarker[];
  route?: MapCoordinate[];
  height?: string;
  onMapClick?: ((coordinate: MapCoordinate) => void) | undefined;
  onMarkerDragEnd?: ((markerId: string, coordinate: MapCoordinate) => void) | undefined;
  className?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <div
      className={`relative isolate z-0 w-full overflow-hidden rounded-2xl border border-border bg-muted ${className}`}
      style={{ height, minHeight: "12rem" }}
      aria-label="Carte interactive de Korhogo"
    >
      {!ready ? (
        <div className="grid h-full place-items-center text-sm text-muted-foreground">Chargement de la carte…</div>
      ) : (
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Chargement de la carte…</div>}>
          <LeafletMap markers={markers} route={route} onMapClick={onMapClick} onMarkerDragEnd={onMarkerDragEnd} />
        </Suspense>
      )}
    </div>
  );
}
