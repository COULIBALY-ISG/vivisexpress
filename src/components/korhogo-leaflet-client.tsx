import "leaflet/dist/leaflet.css";
import L, { type LatLngExpression, type LeafletMouseEvent } from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { KorhogoMapMarker, MapCoordinate } from "./korhogo-map";

const KORHOGO_CENTER: LatLngExpression = [9.458, -5.6296];
const KORHOGO_BOUNDS: L.LatLngBoundsExpression = [[9.38, -5.72], [9.53, -5.54]];
const TILE_URL = import.meta.env["VITE_OSM_TILE_URL"]?.trim() || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

const markerIcon = (kind: KorhogoMapMarker["kind"]) => {
  const [color, symbol] = kind === "restaurant" ? ["#e85a2a", "🍴"]
    : kind === "client" ? ["#168a55", "⌖"]
      : kind === "driver" ? ["#203c30", "🛵"]
        : ["#a5442d", "•"];
  return L.divIcon({
    className: "vivis-leaflet-marker",
    html: `<span style="display:grid;place-items:center;width:34px;height:34px;border:3px solid white;border-radius:50%;background:${color};box-shadow:0 2px 8px #0005;color:white;font-size:17px;line-height:1">${symbol}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
};

function MapInteraction({ onMapClick }: { onMapClick?: ((coordinate: MapCoordinate) => void) | undefined }) {
  useMapEvents({
    click: (event: LeafletMouseEvent) => onMapClick?.({ lat: event.latlng.lat, lng: event.latlng.lng }),
  });
  return null;
}

function MapBounds({ markers, route }: { markers: KorhogoMapMarker[]; route: MapCoordinate[] }) {
  const map = useMap();
  const coordinateKey = [...markers.map(({ position }) => `${position.lat},${position.lng}`), ...route.map(({ lat, lng }) => `${lat},${lng}`)].join("|");
  useEffect(() => {
    const points = [...markers.map(({ position }) => position), ...route];
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points.map(({ lat, lng }) => L.latLng(lat, lng))), { padding: [28, 28], maxZoom: 16 });
    } else if (points.length === 1) {
      map.setView([points[0]!.lat, points[0]!.lng], Math.max(map.getZoom(), 15));
    }
  }, [coordinateKey, map]);
  return null;
}

export function KorhogoLeafletClient({
  markers,
  route,
  onMapClick,
  onMarkerDragEnd,
}: {
  markers: KorhogoMapMarker[];
  route: MapCoordinate[];
  onMapClick?: ((coordinate: MapCoordinate) => void) | undefined;
  onMarkerDragEnd?: ((markerId: string, coordinate: MapCoordinate) => void) | undefined;
}) {
  const routePositions = useMemo<LatLngExpression[]>(() => route.map(({ lat, lng }) => [lat, lng]), [route]);
  return (
    <MapContainer
      center={KORHOGO_CENTER}
      zoom={14}
      minZoom={12}
      maxZoom={18}
      maxBounds={KORHOGO_BOUNDS}
      maxBoundsViscosity={0.82}
      scrollWheelZoom
      style={{ width: "100%", height: "100%", zIndex: 0 }}
      className="z-0"
    >
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
      <MapInteraction onMapClick={onMapClick} />
      <MapBounds markers={markers} route={route} />
      {routePositions.length > 1 && <Polyline positions={routePositions} pathOptions={{ color: "#168a55", weight: 5, opacity: 0.82, lineCap: "round", lineJoin: "round" }} />}
      {markers.map((marker) => (
        <Marker
          key={marker.id}
          position={[marker.position.lat, marker.position.lng]}
          icon={markerIcon(marker.kind)}
          draggable={marker.draggable ?? false}
          {...(marker.draggable && onMarkerDragEnd ? { eventHandlers: {
            dragend: (event) => {
              const point = event.target.getLatLng();
              onMarkerDragEnd(marker.id, { lat: point.lat, lng: point.lng });
            },
          } } : {})}
        >
          <Tooltip direction="top" offset={[0, -16]}>{marker.label}</Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
