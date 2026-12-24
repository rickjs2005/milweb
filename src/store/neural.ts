import { create } from "zustand";
import { worksOf } from "@/data/portfolio";
import { interactableById } from "@/game/interaction/interactables";
import { resetHand } from "@/game/world/floors/lab/neural/link";
import { REST_SHAPE, stepForm, type FormId, type ShapeId } from "@/game/world/floors/lab/neural/plan";
import { TECHNOLOGIES } from "@/game/world/floors/lab/neural/catalog";
import { PLACES, type PlaceId } from "@/game/world/places";
import { useInteraction } from "@/store/interaction";

/**
 * The Neural Core as its visitor has it (the Lab's pit, 24 Dec 2026): which form is chosen, and what
 * of it is asked about. Things that never stand for one another:
 *
 *   form        what the selector says, one of the six. A form is not a project: the numbers 01 to 06
 *               are the catalogue's, and are nowhere in here.
 *   shape       what the cloud is asked to be. It is the form, except on the black hole: that one is
 *               made by a run of Python and by nothing else, and until then the cloud stays what it was.
 *   picked      the project whose light is chosen, by its name in the catalogue.
 *   technology  on the helix, the one asked about; storey, on the headquarters, the one lit.
 *   layer       what is open over the core: the six forms, or the list of the projects.
 *   behind      whether the exercise was gone to from here: closing it comes back.
 *   away        the project whose place in the gallery was gone to from here: closing the gallery comes
 *               back to the same light, the core as it was left.
 */
export type Layer = "forms" | "projects" | null;

interface NeuralState {
  form: FormId;
  shape: ShapeId;
  picked: string | null;
  technology: string | null;
  storey: PlaceId | null;
  layer: Layer;
  /** On the Genesis: whether what the concept is has been asked for. */
  concept: boolean;
  behind: boolean;
  away: string | null;
  /** How many times a form has been chosen: a sound answers each. */
  chosen: number;

  /** Opens the core at the command post, as it is at rest. */
  open: () => void;
  /** Chooses a form. The black hole's is the exercise: it opens, and nothing falls until Python answers. */
  choose: (form: FormId) => void;
  step: (by: number) => void;
  pick: (id: string | null) => void;
  ask: (technology: string | null) => void;
  light: (storey: PlaceId | null) => void;
  show: (layer: Layer) => void;
  explain: (concept: boolean) => void;
  /** Goes back one step of what is open over the core. False when there is nothing: the core itself is to be closed. */
  back: () => boolean;
  /** Out of the exercise, back to the core: the cloud comes out of the hole as what it was, or as `form`. */
  fromHole: (form?: ShapeId) => void;
  /** To a project's place in the gallery, to come back from. */
  toGallery: (id: string) => void;
  /** Closing the gallery it was gone to from here. False when it was not. */
  fromGallery: () => boolean;
  /** To the door of the Genesis room, on foot from there. */
  toGenesis: () => void;
  /** Closed: back to the hall, and the cloud to a brain. */
  leave: () => void;
}

const REST = { form: REST_SHAPE, shape: REST_SHAPE, picked: null, technology: null, storey: null, layer: null, concept: false, behind: false } as const satisfies Partial<NeuralState>;
/** What was asked about in one form is not asked about in another — but a project picked stays picked where it has a light. */
const CLEARED = { technology: null, storey: null, layer: null, concept: false } as const;
const LIT: readonly FormId[] = ["brain", "dna", "galaxy"];

export const NEURAL_THING = "neural:lab";
const HOLE_THING = "hole:lab";

export const useNeural = create<NeuralState>()((set, get) => ({
  ...REST,
  away: null,
  chosen: 0,

  open: () => {
    const thing = interactableById(NEURAL_THING);
    if (!thing) return;
    // Come back to from the gallery, it is as it was left; otherwise as it is at rest.
    if (get().away !== null) set({ picked: get().away, away: null, layer: null, behind: false });
    else {
      resetHand();
      set(REST);
    }
    useInteraction.getState().use(thing);
  },
  choose: (form) => {
    const { shape, form: now, chosen } = get();
    if (form === "hole") {
      const thing = interactableById(HOLE_THING);
      if (!thing) return;
      set({ ...CLEARED, form, picked: null, behind: true, chosen: now === form ? chosen : chosen + 1 });
      if (useInteraction.getState().panel?.kind !== "hole") useInteraction.getState().use(thing);
      return;
    }
    if (useInteraction.getState().panel?.kind === "hole") {
      get().fromHole(form);
      return;
    }
    set({ ...CLEARED, form, shape: form, picked: LIT.includes(form) ? get().picked : null, chosen: form === shape && now === form ? chosen : chosen + 1 });
  },
  step: (by) => get().choose(stepForm(get().form, by)),
  pick: (picked) => {
    if (picked !== null && !worksOf("lab").some((work) => work.slug === picked)) return;
    set({ picked, technology: null, layer: null });
  },
  ask: (technology) => {
    if (technology !== null && !TECHNOLOGIES.includes(technology)) return;
    set({ technology, picked: null, layer: null });
  },
  light: (storey) => {
    if (storey !== null && !PLACES.includes(storey)) return;
    set({ storey });
  },
  show: (layer) => set({ layer: get().layer === layer ? null : layer }),
  explain: (concept) => set({ concept }),
  back: () => {
    const { layer, concept, picked, technology, storey } = get();
    if (layer) set({ layer: null });
    else if (concept) set({ concept: false });
    else if (picked) set({ picked: null });
    else if (technology) set({ technology: null });
    else if (storey) set({ storey: null });
    else return false;
    return true;
  },
  fromHole: (form) => {
    const thing = interactableById(NEURAL_THING);
    if (!thing) return;
    const shape = form ?? get().shape;
    set({ ...CLEARED, form: shape, shape, picked: null, behind: false, chosen: get().chosen + (form ? 1 : 0) });
    useInteraction.getState().use(thing);
  },
  toGallery: (id) => {
    if (!worksOf("lab").some((work) => work.slug === id)) return;
    set({ away: id, layer: null });
    useInteraction.getState().close();
    useInteraction.getState().requestVisit(id, "lab");
  },
  fromGallery: () => {
    if (get().away === null) return false;
    useInteraction.getState().close();
    useInteraction.getState().requestVisit(NEURAL_THING, "lab");
    return true;
  },
  toGenesis: () => {
    get().leave();
    useInteraction.getState().close();
    useInteraction.getState().requestVisit("genesis-door:lab", "lab");
  },
  leave: () => {
    resetHand();
    set({ ...REST, away: null });
  },
}));
