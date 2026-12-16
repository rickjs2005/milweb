"use client";

import { useState } from "react";
import { OFFICE, type Work } from "@/data/portfolio";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";

/*
 * Parts of a piece's presentation that more than one panel shows: the guarantees the light site
 * lists where somebody decides, and the piece as each kind of screen shows it. The Projects
 * floor's presentation (ProjectPanels.tsx) and the sketch and Lab sheets (Panels.tsx) share them.
 */

/** The guarantees the light site lists where somebody decides: each one already offered. */
export function Seals() {
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5" data-testid="trust-seals">
      {OFFICE.trust.map((seal) => (
        <li key={seal.en} className="flex items-baseline gap-2 text-xs leading-snug text-ash">
          <span aria-hidden="true" className="text-signal">
            ✓
          </span>
          {seal[locale]}
        </li>
      ))}
    </ul>
  );
}

const DEVICE_IDS = ["desktop", "tablet", "phone"] as const;
type DeviceId = (typeof DEVICE_IDS)[number];

/** How large each device's picture is (tools/content/devices.mts), and how much of the panel's width its frame takes. */
const DEVICE_SHAPE: Record<DeviceId, { width: number; height: number; frame: string }> = {
  desktop: { width: 1200, height: 750, frame: "w-full" },
  tablet: { width: 720, height: 1036, frame: "w-[70%]" },
  phone: { width: 480, height: 1040, frame: "w-[48%]" },
};

/**
 * A screenshot inside the outline of the device it was taken as: a laptop, a tablet, a phone of
 * the present kind (thin frame, a pill at the top). The frames are drawn here, and are nobody's.
 */
function DeviceFrame({ device, src, alt }: { device: DeviceId; src: string; alt: string }) {
  const { width, height, frame } = DEVICE_SHAPE[device];
  const picture = (rounded: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={`block h-auto w-full ${rounded}`} loading="lazy" />
  );
  if (device === "desktop") {
    return (
      <div className={frame}>
        <div className="rounded-t-lg border-[6px] border-b-[8px] border-[#2b2927] bg-black">{picture("")}</div>
        <div className="mx-[-5%] h-2 rounded-b-lg bg-[#3a3734]" />
      </div>
    );
  }
  if (device === "tablet") {
    return <div className={`${frame} overflow-hidden rounded-[18px] border-[9px] border-[#2b2927] bg-black`}>{picture("rounded-[9px]")}</div>;
  }
  return (
    <div className={`${frame} relative overflow-hidden rounded-[30px] border-[7px] border-[#2b2927] bg-black`}>
      <span aria-hidden="true" className="absolute left-1/2 top-[7px] z-10 h-[13px] w-[28%] -translate-x-1/2 rounded-full bg-black" />
      {picture("rounded-[23px]")}
    </div>
  );
}

/**
 * The piece as each kind of screen shows it: screenshots of its live address, one device at a
 * time. Only a piece that is online has them.
 */
export function Devices({ devices, title }: { devices: NonNullable<Work["devices"]>; title: string }) {
  const { exhibit } = useDictionary();
  const available = DEVICE_IDS.filter((id) => devices[id]);
  const [chosen, setChosen] = useState<DeviceId>("desktop");
  const shown = available.includes(chosen) ? chosen : available[0];
  const src = shown ? devices[shown] : null;
  if (!shown || !src) return null;

  return (
    <section className="mt-8" data-testid="exhibit-devices" data-device={shown}>
      <h3 className="hq-label text-smoke">{exhibit.devices.title}</h3>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={exhibit.devices.title}>
        {available.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === shown}
            onClick={() => setChosen(id)}
            className={`hq-label min-h-11 border px-4 ${id === shown ? "border-signal text-signal" : "border-line text-ash hover:text-paper focus-visible:text-paper"}`}
            data-testid={`exhibit-device-${id}`}
          >
            {exhibit.devices[id]}
          </button>
        ))}
      </div>
      <div className="mt-4 flex justify-center border border-line bg-ink/60 px-5 py-6">
        <DeviceFrame device={shown} src={src} alt={`${title} — ${exhibit.devices[shown]}`} />
      </div>
    </section>
  );
}
