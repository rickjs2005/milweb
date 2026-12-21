import { create } from "zustand";
import type { PlaceId } from "@/game/world/places";
import type { ZoneId } from "@/game/world/zones";

/** A ride in the lift, from the moment a floor is chosen until its doors open there. */
export interface Travel {
  readonly from: PlaceId;
  readonly to: PlaceId;
  /** The cabin the visitor is riding in. */
  readonly cabin: number;
  /** 0..1 while the destination is being brought in. */
  readonly progress: number;
}

/** Who greets a visitor: the receptionist behind her desk, the host behind his. */
/** Who greets or speaks to the visitor as they come: the receptionist, the office's host, a floor's guide — or, once a visit, Iara in the Genesis room. */
export type Hailer = "receptionist" | "host" | "guide" | "genesis";

interface WorldState {
  /** The entrance sensor wants the doors open. Audio (Stage 7) hooks door sounds to this. */
  entranceOpen: boolean;
  /** Where the player is standing; null while nobody is being controlled. */
  zone: ZoneId | null;
  /** The stop of the lifts the visitor is at. */
  place: PlaceId;
  travel: Travel | null;
  /** The last ride could not be made (the floor did not load): the panel says so. */
  travelFailed: boolean;
  /** How many times somebody of the house has greeted the visitor: the interface says their hello on each. */
  hails: number;
  /** Who made the last greeting: the receptionist in the lobby, or the host of the office. */
  hailer: Hailer;
  setEntranceOpen: (open: boolean) => void;
  setZone: (zone: ZoneId | null) => void;
  /** Asks for a ride. Ignored while one is under way, or to where the visitor already is. */
  requestTravel: (to: PlaceId, cabin: number) => void;
  reportTravel: (progress: number) => void;
  /**
   * The ride is over: `arrived` says whether the visitor is now at its destination. A ride that
   * failed ends where it began — or at `fallback`, when that place is no longer there to go back to.
   */
  endTravel: (arrived: boolean, fallback?: PlaceId) => void;
  /** Back to the lobby with nothing under way (the experience is being torn down or restarted). */
  resetPlace: () => void;
  /** Somebody of the house has just waved at the visitor: the receptionist, unless said otherwise. */
  hail: (who?: Hailer) => void;
}

export const useWorld = create<WorldState>()((set, get) => ({
  entranceOpen: false,
  zone: null,
  place: "ground",
  travel: null,
  travelFailed: false,
  hails: 0,
  hailer: "receptionist",
  setEntranceOpen: (entranceOpen) => set({ entranceOpen }),
  setZone: (zone) => {
    if (get().zone !== zone) set({ zone });
  },
  requestTravel: (to, cabin) => {
    const { place, travel } = get();
    if (travel || to === place) return;
    set({ travel: { from: place, to, cabin, progress: 0 }, travelFailed: false });
  },
  reportTravel: (progress) => {
    const { travel } = get();
    if (travel && Math.abs(travel.progress - progress) > 0.01) set({ travel: { ...travel, progress } });
  },
  endTravel: (arrived, fallback) => {
    const { travel } = get();
    if (!travel) return;
    set({ travel: null, place: arrived ? travel.to : (fallback ?? travel.from), travelFailed: !arrived });
  },
  resetPlace: () => set({ place: "ground", travel: null, travelFailed: false }),
  hail: (who = "receptionist") => set({ hails: get().hails + 1, hailer: who }),
}));
