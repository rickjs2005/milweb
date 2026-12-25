"use client";

import { useEffect, useState } from "react";
import { levelNumber, type PlaceId } from "@/game/world/places";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useWorld } from "@/store/world";

const two = (value: number) => String(value).padStart(2, "0");
/** How long the name of a floor stays on screen after the doors open on it. */
const ARRIVAL_SECONDS = 3.6;

/**
 * The ride, as the visitor sees it: while the picture is dark, where the lift is going and how
 * much of that floor has arrived; when the light comes back, the floor's name for a moment.
 */
export function TravelOverlay() {
  const travel = useWorld((state) => state.travel);
  const place = useWorld((state) => state.place);
  const failed = useWorld((state) => state.travelFailed);
  const { lift, floors } = useDictionary();
  const [arrival, setArrival] = useState<PlaceId | null>(null);

  const nameOf = (stop: PlaceId) => (stop === "ground" ? lift.ground : floors[stop].name);
  const lineOf = (stop: PlaceId) => (stop === "ground" ? lift.groundLine : floors[stop].line);
  const markOf = (stop: PlaceId) => (stop === "ground" ? lift.groundMark : two(levelNumber(stop)));

  // A ride that ended somewhere new announces the place; the first place of all does not.
  const [known, setKnown] = useState(place);
  if (known !== place) {
    setKnown(place);
    setArrival(place);
  }
  useEffect(() => {
    if (!arrival) return;
    const timer = window.setTimeout(() => setArrival(null), ARRIVAL_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [arrival]);

  if (travel) {
    const up = levelNumber(travel.to) > levelNumber(travel.from);
    return (
      <div
        // While the doors shut there is nothing over the cabin; in the dark, one number and one name.
        className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center ${travel.dark ? "motion-safe:animate-[hq-rise_0.35s_ease-out]" : "invisible"}`}
        role="status"
        data-testid="travel"
        data-to={travel.to}
        data-dark={travel.dark}
      >
        <p className="hq-label text-signal">{up ? lift.up : lift.down}</p>
        <p className="hq-wordmark mt-6 text-[clamp(4rem,16vw,9rem)] text-paper tabular-nums">{markOf(travel.to)}</p>
        <p className="mt-4 font-display text-2xl font-semibold tracking-tight text-paper">{nameOf(travel.to)}</p>
        <div className="mt-8 h-px w-40 bg-line" aria-hidden="true">
          <div className="h-px origin-left bg-signal transition-transform duration-300" style={{ transform: `scaleX(${travel.progress})` }} />
        </div>
      </div>
    );
  }

  // A ride that could not be made: said where the visitor is looking, whoever asked for it
  // (the cabin's panel says it too, but a ride asked from the menu has no panel open).
  if (failed) {
    return (
      <p
        className="pointer-events-none absolute inset-x-0 top-[13%] z-20 mx-auto w-fit max-w-[90%] border border-danger/50 bg-ink/80 px-5 py-3 text-center text-sm text-danger"
        role="alert"
        data-testid="travel-failed"
      >
        {lift.failed}
      </p>
    );
  }

  if (!arrival) return null;
  return (
    <div
      className="hq-over-scene pointer-events-none absolute inset-x-0 top-[13%] z-20 flex flex-col items-center px-6 text-center motion-safe:animate-[hq-arrive_3.6s_ease-out_forwards]"
      aria-live="polite"
      data-testid="arrival"
      data-place={arrival}
    >
      <p className="hq-label text-signal">{arrival === "ground" ? lift.groundMark : lift.level(markOf(arrival))}</p>
      <p className="mt-4 font-display text-3xl font-semibold tracking-tight text-paper sm:text-4xl">{nameOf(arrival)}</p>
      <p className="mt-3 max-w-sm text-sm text-ash">{lineOf(arrival)}</p>
    </div>
  );
}
