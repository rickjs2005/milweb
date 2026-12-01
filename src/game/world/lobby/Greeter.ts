import { Group } from "three";
import { CHARACTERS, characterById, type CharacterDefinition, type CharacterId } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar } from "@/game/characters/CharacterAvatar";
import type { CharacterModelId } from "@/game/characters/contract";
import { HQ } from "@/game/world/layout";

/** Who is at the desk when the visitor is `chosen`: the other person of the roster. */
export const greeterFor = (chosen: CharacterId): CharacterDefinition =>
  CHARACTERS.find((character) => character.id !== chosen) ?? characterById(chosen);

/**
 * The person behind the reception desk: whoever of the roster the visitor did not choose to
 * be. They stand, they breathe, and the interface speaks for them when the visitor comes up
 * to the desk. No library, no pathfinding: a colleague at their post.
 */
export class Greeter {
  readonly root = new Group();
  private avatar: CharacterAvatar | null = null;
  private readonly avatars = new Map<string, CharacterAvatar>();

  constructor(private readonly models: Readonly<Record<CharacterModelId, CharacterModel>>) {
    const { podium, reception } = HQ;
    this.root.name = "Greeter";
    // Behind the desk, facing the doors.
    this.root.position.set(0, podium.height, reception.desk.backZ - 0.8);
  }

  /** Puts the right person at the desk for a visitor who is `chosen`. */
  cast(chosen: CharacterId): void {
    const definition = greeterFor(chosen);
    let next = this.avatars.get(definition.id);
    if (!next) {
      next = new CharacterAvatar(this.models[definition.model], definition);
      next.setHeading(0);
      next.setState("idle", true);
      this.avatars.set(definition.id, next);
    }
    if (next === this.avatar) return;
    if (this.avatar) this.root.remove(this.avatar.root);
    this.root.add(next.root);
    this.avatar = next;
  }

  update(delta: number): void {
    this.avatar?.update(delta, 0);
  }

  /** Frees every avatar it made. The host removes `root` from the scene. */
  dispose(): void {
    for (const avatar of this.avatars.values()) avatar.dispose();
    this.avatars.clear();
    this.avatar = null;
    this.root.clear();
  }
}
