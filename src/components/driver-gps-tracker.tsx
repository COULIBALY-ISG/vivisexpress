import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { setOrderGpsTracking, updateDriverOrderLocation } from "@/lib/location.functions";

export type DriverGpsTrackOrder = {
  dbId?: string;
  driverCode?: string | null;
  gpsTrackingEnabled?: boolean;
  status: string;
  restaurantStatus?: string | null;
};

export function DriverGpsTracker({ code, orders }: { code: string; orders: DriverGpsTrackOrder[] }) {
  const updateLocation = useServerFn(updateDriverOrderLocation);
  const stopTracking = useServerFn(setOrderGpsTracking);
  const lastSent = useRef(new Map<string, { at: number; lat: number; lng: number }>());
  const reported = useRef(new Set<string>());
  const trackingOrders = orders.filter((order) =>
    order.dbId && order.driverCode === code && order.gpsTrackingEnabled && order.status === "en_livraison" && order.restaurantStatus !== "livree",
  );
  const trackingKey = trackingOrders.map((order) => order.dbId).sort().join("|");

  useEffect(() => {
    if (!trackingKey || !code) return;
    if (!navigator.geolocation) {
      toast.error("Le GPS n'est pas disponible sur cet appareil.");
      for (const order of trackingOrders) {
        if (order.dbId) void stopTracking({ data: { code, orderId: order.dbId, enabled: false } }).catch(() => {});
      }
      return;
    }
    const activeIds = trackingKey.split("|");
    const sendPosition = (orderId: string, position: GeolocationPosition) => {
      const previous = lastSent.current.get(orderId);
      const now = Date.now();
      if (previous && now - previous.at < 10_000) return;
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      lastSent.current.set(orderId, { at: now, lat, lng });
      void updateLocation({ data: { code, orderId, lat, lng } }).catch((error) => {
        if (reported.current.has(orderId)) return;
        reported.current.add(orderId);
        toast.error(error instanceof Error ? error.message : "Position GPS non transmise");
      });
    };
    const watches = activeIds.map((orderId) => navigator.geolocation.watchPosition(
      (position) => sendPosition(orderId, position),
      (error) => {
        if (reported.current.has(orderId)) return;
        reported.current.add(orderId);
        toast.error(error.code === 1
          ? "Autorisez la position GPS pour partager le suivi de cette commande."
          : "Position GPS indisponible. Vérifiez le GPS de votre téléphone.");
        if (error.code === 1) {
          void stopTracking({ data: { code, orderId, enabled: false } }).catch(() => {});
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    ));
    const heartbeat = window.setInterval(() => {
      for (const orderId of activeIds) {
        navigator.geolocation.getCurrentPosition(
          (position) => sendPosition(orderId, position),
          () => {},
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
        );
      }
    }, 15_000);
    return () => {
      watches.forEach((watch) => navigator.geolocation.clearWatch(watch));
      window.clearInterval(heartbeat);
    };
  }, [trackingKey, code, updateLocation, stopTracking]);

  return null;
}
