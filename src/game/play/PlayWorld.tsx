"use client";

import { useFrame } from "@react-three/fiber";
import {
  CapsuleCollider,
  CuboidCollider,
  Physics,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import { characterById } from "@/data/characters";
import { CASTING_HEADING, CASTING_SPOT, SPAWN, SPAWN_HEADING } from "@/game/camera/shots";
import { doorLeafCollider, exteriorColliders, floorColliders, liftDoorCollider, STAFF_BODY } from "@/game/physics/colliders";
import { staffLink } from "@/game/staff/link";
import { KIND_GROUPS, PLAYER_GROUPS } from "@/game/physics/groups";
import { CHARACTER_CAPSULE, RapierCharacterBody } from "@/game/physics/RapierCharacterBody";
import { playerLink } from "@/game/player/link";
import type { PlayerSystem } from "@/game/player/PlayerSystem";
import type { ExteriorRuntime } from "@/game/world/exterior/runtime";
import type { LiftDoors } from "@/game/world/lifts/LiftDoors";
import { doorSections, genesisLink, SECTION } from "@/game/world/floors/lab/genesisDoor";
import { GENESIS } from "@/game/world/floors/lab/plan";
import { CABINS, floorById } from "@/game/world/places";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";

/** Physics steps first, then the player reads the result, then the camera (see CameraRig). */
const PHYSICS_PRIORITY = -6;
const PLAYER_PRIORITY = -4;

/** Everything a body can bump into, straight from the layout. */
function StaticColliders() {
  // The ground and every floor above it: they stand over one another and never meet.
  const colliders = useMemo(() => [...exteriorColliders(), ...floorColliders()], []);
  return (
    <RigidBody type="fixed" colliders={false}>
      {colliders.map((collider) => (
        <CuboidCollider
          key={collider.id}
          name={collider.id}
          args={[...collider.halfExtents]}
          position={[...collider.center]}
          rotation={[collider.pitch ?? 0, 0, 0]}
          collisionGroups={KIND_GROUPS[collider.kind]}
        />
      ))}
    </RigidBody>
  );
}

/** The sliding door leaves as moving obstacles: shut means shut. */
function DoorColliders({ exterior }: { exterior: ExteriorRuntime }) {
  const left = useRef<RapierRigidBody>(null);
  const right = useRef<RapierRigidBody>(null);
  const leaves = useMemo(() => ({ left: doorLeafCollider(-1), right: doorLeafCollider(1) }), []);

  useBeforePhysicsStep(() => {
    const travel = exterior.doorTravel;
    const [lx, ly, lz] = leaves.left.center;
    const [rx, ry, rz] = leaves.right.center;
    left.current?.setNextKinematicTranslation({ x: lx - travel, y: ly, z: lz });
    right.current?.setNextKinematicTranslation({ x: rx + travel, y: ry, z: rz });
  });

  return (
    <>
      <RigidBody ref={left} type="kinematicPosition" colliders={false} position={[...leaves.left.center]}>
        <CuboidCollider args={[...leaves.left.halfExtents]} collisionGroups={KIND_GROUPS.glass} />
      </RigidBody>
      <RigidBody ref={right} type="kinematicPosition" colliders={false} position={[...leaves.right.center]}>
        <CuboidCollider args={[...leaves.right.halfExtents]} collisionGroups={KIND_GROUPS.glass} />
      </RigidBody>
    </>
  );
}

/** How far apart the leaves of a lift's door must be before a body can walk between them. */
const PASSABLE = 0.8;
/** Where a doorway's collider waits while its door is open: far under everything. */
const PARKED = -500;

/**
 * The doors of the lifts as obstacles. One collider per cabin, standing in the doorway of the
 * stop the visitor is at while the leaves are together, and taken away once they have parted.
 */
function LiftDoorColliders({ lifts }: { lifts: LiftDoors }) {
  const bodies = useRef<(RapierRigidBody | null)[]>([]);
  const doorways = useMemo(() => Array.from({ length: CABINS }, (_, cabin) => liftDoorCollider(cabin)), []);

  useBeforePhysicsStep(() => {
    doorways.forEach((doorway, cabin) => {
      const [x, y, z] = doorway.center;
      const open = lifts.opennessOf(cabin) >= PASSABLE;
      bodies.current[cabin]?.setNextKinematicTranslation({ x, y: open ? PARKED : lifts.floor + y, z });
    });
  });

  return (
    <>
      {doorways.map((doorway, cabin) => (
        <RigidBody
          key={doorway.id}
          ref={(body) => {
            bodies.current[cabin] = body;
          }}
          type="kinematicPosition"
          colliders={false}
          position={[doorway.center[0], PARKED, doorway.center[2]]}
        >
          <CuboidCollider args={[...doorway.halfExtents]} collisionGroups={KIND_GROUPS.solid} />
        </RigidBody>
      ))}
    </>
  );
}

/**
 * The leaves of the Lab's Genesis door (floors/lab/genesisDoor.ts): four sections, each a body that
 * goes where the door puts it before every step of the physics — shut means shut, open leaves
 * nothing in the doorway, and nothing is ever moved by them (the door does not close on anybody).
 */
function GenesisDoorColliders() {
  const bodies = useRef<(RapierRigidBody | null)[]>([]);
  const floor = useMemo(() => floorById("lab").y, []);
  const shut = useMemo(() => doorSections(0), []);
  const half = useMemo(() => [shut[0]!.width / 2 - 0.002, (GENESIS.door.height - SECTION.gap) / 2, SECTION.thickness / 2 + 0.01] as const, [shut]);
  useBeforePhysicsStep(() => {
    genesisLink.sections.forEach((section, index) => {
      bodies.current[index]?.setNextKinematicTranslation({ x: section.x, y: floor + half[1], z: section.z });
    });
  });
  return (
    <>
      {shut.map((section, index) => (
        <RigidBody
          key={index}
          ref={(body) => {
            bodies.current[index] = body;
          }}
          type="kinematicPosition"
          colliders={false}
          position={[section.x, floor + half[1], section.z]}
        >
          <CuboidCollider args={[...half]} collisionGroups={KIND_GROUPS.solid} />
        </RigidBody>
      ))}
    </>
  );
}

/**
 * The people of the floor on stage, as obstacles (16 Dec 2026): one body each, that follows them
 * as they go about the floor (game/staff/link.ts), parked under everything when nobody is there.
 */
function StaffColliders() {
  const bodies = useRef<(RapierRigidBody | null)[]>([]);
  useBeforePhysicsStep(() => {
    staffLink.bodies.forEach((at, index) => {
      bodies.current[index]?.setNextKinematicTranslation(at.on ? { x: at.x, y: at.y + STAFF_BODY.height / 2, z: at.z } : { x: at.x, y: PARKED, z: at.z });
    });
  });
  return (
    <>
      {staffLink.bodies.map((_, index) => (
        <RigidBody
          key={index}
          ref={(body) => {
            bodies.current[index] = body;
          }}
          type="kinematicPosition"
          colliders={false}
          position={[0, PARKED, 0]}
        >
          <CuboidCollider args={[STAFF_BODY.half, STAFF_BODY.height / 2, STAFF_BODY.half]} collisionGroups={KIND_GROUPS.bounds} />
        </RigidBody>
      ))}
    </>
  );
}

/** React host of the player: gives PlayerSystem a body in the physics world and a heartbeat. */
function Player({ player }: { player: PlayerSystem }) {
  const { world, rapier } = useRapier();
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const phase = useExperience((state) => state.phase);
  const character = useSettings((state) => state.character);
  // With a panel open, or in a moving lift, the keys are not for walking.
  const held = useInteraction((state) => state.panel !== null);
  // Nor, on the ground floor, with the menu open over the scene.
  const ground = useWorld((state) => state.place === "ground");
  const choosing = useInteraction((state) => state.menu) && ground;
  const riding = useWorld((state) => state.travel !== null);

  useEffect(() => {
    player.suspend(held || choosing || riding);
  }, [held, choosing, riding, player]);

  useEffect(() => {
    if (!body.current || !collider.current) return;
    const characterBody = new RapierCharacterBody(rapier, world, body.current, collider.current);
    player.attach(characterBody);
    player.listenToZone((zone) => useWorld.getState().setZone(zone));
    playerLink.sight = characterBody.sight;
    return () => {
      playerLink.sight = null;
      player.attach(null);
      player.listenToZone(() => {});
      useWorld.getState().setZone(null);
      characterBody.dispose();
    };
  }, [world, rapier, player]);

  useEffect(() => {
    player.cast(characterById(character), window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [character, player]);

  // Phase changes that move the character happen behind the curtain (see the interface).
  useEffect(() => {
    if (phase === "playing") player.place(SPAWN, SPAWN_HEADING, true);
    else if (phase === "tour") player.withdraw();
    else player.place(CASTING_SPOT, CASTING_HEADING, false);
  }, [phase, player]);

  useBeforePhysicsStep((physics) => player.step(physics.timestep));
  useFrame((_, delta) => player.frame(delta), PLAYER_PRIORITY);

  const { radius, height, skin } = CHARACTER_CAPSULE;
  const halfLength = height / 2 - radius;
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[...CASTING_SPOT]}>
      <CapsuleCollider
        ref={collider}
        args={[halfLength, radius]}
        position={[0, height / 2 + skin, 0]}
        collisionGroups={PLAYER_GROUPS}
      />
      <primitive object={player.root} />
    </RigidBody>
  );
}

/** Tells the loader that the physics engine is up (it suspends until its WebAssembly is ready). */
function PhysicsReady({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

interface PlayWorldProps {
  exterior: ExteriorRuntime;
  player: PlayerSystem;
  lifts: LiftDoors;
  onReady: () => void;
}

/**
 * The physical world and the character in it. Lives in its own chunk: the physics engine is
 * the largest dependency of the game and nothing before the character needs it.
 */
export default function PlayWorld({ exterior, player, lifts, onReady }: PlayWorldProps) {
  return (
    <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} interpolate updatePriority={PHYSICS_PRIORITY}>
      <StaticColliders />
      <DoorColliders exterior={exterior} />
      <LiftDoorColliders lifts={lifts} />
      <StaffColliders />
      <GenesisDoorColliders />
      <Player player={player} />
      <PhysicsReady onReady={onReady} />
    </Physics>
  );
}
