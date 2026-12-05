"use client";

import { useEffect, useState } from "react";
import { getSiteContent, updateSiteContent } from "@/lib/site-content";

export const PICKUP_ADDRESS_KEY = "pickup-address";

export interface PickupAddress {
  address: string;
  hours: string;
  phone: string;
}

// Used until an admin saves a different pickup address.
export const DEFAULT_PICKUP_ADDRESS: PickupAddress = {
  address: "თბილისი, ვასილ კაკაბაძის ქ. N8",
  hours: "სამუშაო დღეებში 20:00 - 22:00",
  phone: "+995 577 02 77 00",
};

function parsePickupAddress(content: string | null): PickupAddress {
  if (!content) return DEFAULT_PICKUP_ADDRESS;
  try {
    const parsed = JSON.parse(content) as Partial<PickupAddress>;
    return {
      address: parsed.address || DEFAULT_PICKUP_ADDRESS.address,
      hours: parsed.hours ?? DEFAULT_PICKUP_ADDRESS.hours,
      phone: parsed.phone ?? DEFAULT_PICKUP_ADDRESS.phone,
    };
  } catch {
    return DEFAULT_PICKUP_ADDRESS;
  }
}

export async function fetchPickupAddress(): Promise<PickupAddress> {
  try {
    const { content } = await getSiteContent(PICKUP_ADDRESS_KEY);
    return parsePickupAddress(content);
  } catch {
    return DEFAULT_PICKUP_ADDRESS;
  }
}

/** Admin only. */
export async function savePickupAddress(
  value: PickupAddress,
): Promise<PickupAddress> {
  const { content } = await updateSiteContent(
    PICKUP_ADDRESS_KEY,
    JSON.stringify(value),
  );
  return parsePickupAddress(content);
}

/** Text stored on the order as its delivery address for pickup orders. */
export function formatPickupOrderAddress(pickup: PickupAddress): string {
  return `თვითგატანა - ${pickup.address}${pickup.hours ? `, ${pickup.hours}` : ""}`;
}

export function usePickupAddress() {
  const [pickup, setPickup] = useState<PickupAddress>(DEFAULT_PICKUP_ADDRESS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchPickupAddress().then((value) => {
      if (!cancelled) {
        setPickup(value);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { pickup, setPickup, loaded };
}
