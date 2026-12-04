import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_CHARACTER, isCharacterId, type CharacterId } from "@/data/characters";
import { cleanVisitorName, typedVisitorName } from "@/data/visitor";
import { QUALITY_PREFERENCES, type QualityPreference, type QualityTier } from "@/game/quality/profiles";

interface SettingsState {
  /** What the visitor asked for; persisted. */
  quality: QualityPreference;
  /** Who the visitor chose to be; persisted. */
  character: CharacterId;
  /**
   * What the visitor asked to be called, or "" for nobody in particular; persisted, in this
   * browser only. Always clean (see data/visitor.ts).
   */
  visitorName: string;
  /** Whether the building may make a sound; persisted. On until the visitor says otherwise. */
  sound: boolean;
  /** Whether the music plays (under the sound's switch, which silences it too); persisted. */
  music: boolean;
  /** What is actually running after detection and automatic step-downs; not persisted. */
  activeTier: QualityTier | null;
  /** One-visit override from `?quality=`; not persisted. */
  tierOverride: QualityTier | null;

  setQuality: (quality: QualityPreference) => void;
  setCharacter: (character: CharacterId) => void;
  /** Takes what is being typed: cleaned and cut as it goes. */
  setVisitorName: (name: string) => void;
  setSound: (sound: boolean) => void;
  setMusic: (music: boolean) => void;
  setActiveTier: (tier: QualityTier) => void;
  setTierOverride: (tier: QualityTier | null) => void;
}

export const SETTINGS_STORAGE_KEY = "milweb-hq.settings.v1";

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      quality: "auto",
      character: DEFAULT_CHARACTER,
      visitorName: "",
      sound: true,
      music: true,
      activeTier: null,
      tierOverride: null,

      setQuality: (quality) => set({ quality, tierOverride: null }),
      setCharacter: (character) => set({ character }),
      setVisitorName: (name) => set({ visitorName: typedVisitorName(name) }),
      setSound: (sound) => set({ sound }),
      setMusic: (music) => set({ music }),
      setActiveTier: (activeTier) => set({ activeTier }),
      setTierOverride: (tierOverride) => set({ tierOverride }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        quality: state.quality,
        character: state.character,
        visitorName: cleanVisitorName(state.visitorName),
        sound: state.sound,
        music: state.music,
      }),
      // Stored values come from an older build or from someone's dev tools: trust nothing.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<SettingsState>;
        return {
          ...current,
          quality: QUALITY_PREFERENCES.includes(saved.quality as QualityPreference)
            ? (saved.quality as QualityPreference)
            : current.quality,
          character: isCharacterId(saved.character) ? saved.character : current.character,
          visitorName: cleanVisitorName(saved.visitorName),
          sound: typeof saved.sound === "boolean" ? saved.sound : current.sound,
          music: typeof saved.music === "boolean" ? saved.music : current.music,
        };
      },
    },
  ),
);
