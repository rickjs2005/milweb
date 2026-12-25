"use client";

import { useEffect, useState } from "react";
import { cameraCompose } from "@/game/camera/compose";
import { playerLink } from "@/game/player/link";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useWorld } from "@/store/world";

/**
 * What is said to whoever has just come out on the plaza (24 Dec 2026, Rick's brief "Fachada e térreo", 02). It was a line of
 * six keys and, under it, one about the mouse that never went away: eight things to read before the first step, and one of
 * them still there in the middle of a conversation. Now it is one thing at a time, and each only until it has been done, by
 * whatever control does it: how to walk; then how to look, for whoever has not turned the camera yet. Everything else is in
 * the menu, whenever it is wanted.
 */
type Lesson = "walk" | "look" | null;

/** Walked for this long (seconds), or turned the camera this far (radians): it has been learnt. */
const WALKED = 0.35;
const TURNED = 0.12;
/** After the first steps, a moment with nothing said (seconds): the picture of the building is theirs. */
const REST = 1.6;

/** What has been learnt in this visit. Kept past the plaza: whoever comes back down, or changes character, is not taught again. */
const learnt = { walk: false, look: false };

export function FirstSteps({ touch }: { touch: boolean }) {
  const words = useDictionary().controls.first;
  const zone = useWorld((state) => state.zone);
  const [lesson, setLesson] = useState<Lesson>(() => (learnt.walk ? null : "walk"));

  useEffect(() => {
    if (learnt.walk && learnt.look) return;
    let last = performance.now();
    let walked = 0;
    let since = 0;
    let yaw: number | null = null;
    let pitch = 0;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.min(0.25, (now - last) / 1000);
      last = now;
      // The camera is put behind the character as play begins: that is nobody's doing.
      if (yaw === null || !playerLink.onStage || !cameraCompose.touched) [yaw, pitch] = [playerLink.cameraYaw, playerLink.cameraPitch];
      const turned = Math.hypot(Math.atan2(Math.sin(playerLink.cameraYaw - yaw), Math.cos(playerLink.cameraYaw - yaw)), playerLink.cameraPitch - pitch);
      if (cameraCompose.touched && turned > TURNED) learnt.look = true;
      if (!learnt.walk) {
        walked = playerLink.speed > 0.3 ? walked + delta : 0;
        if (walked >= WALKED) learnt.walk = true;
      } else if (!learnt.look) since += delta;
      setLesson(!learnt.walk ? "walk" : !learnt.look && since >= REST ? "look" : null);
      if (learnt.walk && learnt.look) window.clearInterval(timer);
    }, 80);
    return () => window.clearInterval(timer);
  }, []);

  // In the lobby there is something to look at and somebody to talk to: what was not learnt outside is in the menu.
  const inside = zone === "reception" || zone === "lift";
  if (!lesson || inside) return null;
  return (
    <p
      key={lesson}
      className="border border-line-strong bg-ink/70 px-4 py-2.5 text-center text-sm text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]"
      role="status"
      data-testid="first-steps"
      data-lesson={lesson}
    >
      {touch ? words[lesson].touch : words[lesson].keys}
    </p>
  );
}
