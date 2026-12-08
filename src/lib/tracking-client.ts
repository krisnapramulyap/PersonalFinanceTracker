"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import { useDataChanged } from "./events";
import type { TrackingPrefs, WidgetPref } from "./tracking";

export type TrackingState = TrackingPrefs & { widgets: WidgetPref[] };
let cache: Promise<TrackingState | null> | null = null;
export const loadTracking = () => (cache ??= api<TrackingState>("/api/preferences/tracking").catch(() => { cache = null; return null; }));
export const resetTracking = () => { cache = null; };

/** null selama memuat atau bila gagal (tampilan memakai bawaan). */
export function useTracking(): TrackingState | null {
  const [s, setS] = useState<TrackingState | null>(null);
  useEffect(() => { let on = true; loadTracking().then((v) => on && setS(v)); return () => { on = false; }; }, []);
  useDataChanged(() => { resetTracking(); loadTracking().then(setS); });
  return s;
}
