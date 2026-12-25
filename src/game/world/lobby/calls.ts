import type { PlanPoint } from "@/game/staff/navigation";
import { LOBBY_SENSOR } from "@/game/world/lifts/LiftDoors";
import { cabinAt } from "@/game/world/places";
import { useLobby } from "@/store/lobby";
import { useWorld } from "@/store/world";
import { CALL, doorBefore, LIFT_CALL, steppedInto } from "./plan";

/**
 * The lifts of the lobby, between a call and a ride (24 Dec 2026, Rick's brief "Fachada e térreo", 04). One of them answers
 * at a time: the one called from the panel, after a moment, or the one somebody has walked right up to, at once — and going
 * to the other door moves the call there. With a floor decided on, stepping into the cabin is the ride, whichever it is, and
 * nothing is asked again; with none, the cabin has its list, and one may walk out as one walked in. Far from the lifts the
 * call lapses; the floor decided on does not.
 *
 * Fed the visitor's feet every frame while they walk about the ground floor; it reads and writes the two stores and nothing
 * else (store/lobby.ts, `call`; store/world.ts, `requestTravel`), and has no clock but the frames'.
 */
export class LiftCalls {
  /** How long somebody has been quite inside a cabin with a floor decided on, and how long the lift called has been on its way (seconds). */
  private stepped = 0;
  private waited = 0;
  /** The cabin the visitor has come down in, or has been in without choosing: its door closes behind them, and is no call. */
  private leaving = -1;

  reset(): void {
    this.stepped = this.waited = 0;
    this.leaving = -1;
  }

  tick(delta: number, visitor: PlanPoint, calm: boolean): void {
    const at = { x: visitor.x, z: visitor.z };
    const lobby = useLobby.getState();
    const { destination } = lobby;

    const inside = cabinAt(at.x, at.z);
    if (inside >= 0 && !destination) this.leaving = inside;
    else if (this.leaving >= 0) {
      // Out again without having chosen: that call is over with the first step out, and "step in" is not said to their back.
      if (lobby.call?.cabin === this.leaving) lobby.dropCall();
      if (doorBefore(at, LOBBY_SENSOR.close) !== this.leaving) this.leaving = -1;
    }
    const before = doorBefore(at, LOBBY_SENSOR.open);
    if (before >= 0 && before !== this.leaving && lobby.call?.cabin !== before) lobby.callLift(before, "door");

    const { call } = useLobby.getState();
    if (!call || call.ready) this.waited = 0;
    if (call && (Math.hypot(at.x - CALL.x, at.z - CALL.z) > LIFT_CALL.holds || (call.by === "door" && doorBefore(at, LOBBY_SENSOR.close) !== call.cabin))) {
      lobby.dropCall();
      this.waited = 0;
    } else if (call && !call.ready) {
      this.waited += delta;
      if (this.waited >= (calm ? LIFT_CALL.calm : LIFT_CALL.wait)) lobby.liftReady();
    }

    const into = destination ? steppedInto(at) : -1;
    this.stepped = into >= 0 ? this.stepped + delta : 0;
    if (destination && this.stepped > LIFT_CALL.stepped) {
      this.stepped = 0;
      useWorld.getState().requestTravel(destination, into);
    }
  }
}
