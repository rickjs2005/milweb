/**
 * The sentences the lobby keeps besides the memorial's. With the memorial's (1995) they are one line of thought
 * across seventy-five years: a machine may come to think (1950), programming teaches one to think (1995), what
 * machines learned changes every industry (2017), and the work goes to whoever uses it (2025). Each is real, and
 * says where it comes from.
 *
 * Until 23 Dec 2026 each had a wall of the lobby; now they are read one at a time, from the slab by the waiting
 * area (interface/play/LobbyPanels.tsx), and all together in the building's page of text (SiteIndex.tsx).
 */
export const SENTENCES = ["turing", "ng", "huang"] as const;
export type SentenceId = (typeof SENTENCES)[number];

export const isSentenceId = (value: unknown): value is SentenceId => (SENTENCES as readonly unknown[]).includes(value);

/** What is read at the slab, in the order it was said: the memorial's own among them. */
export const REFLECTIONS = ["turing", "jobs", "ng", "huang"] as const;
export type ReflectionId = (typeof REFLECTIONS)[number];
