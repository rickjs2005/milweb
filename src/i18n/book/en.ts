import type { BookWords } from "./types";

export const book: BookWords = {
  title: "Studio notebook",
  close: "Close notebook",
  parts: "Parts of the notebook",
  building: "Building",
  turn: "Turn the page",
  study: "Study",
  made: "An explanatory drawing, made from the building's own measurements.",
  pages: [
    {
      title: "The line",
      lines: [
        "This is the line that appeared while the building was loading: its outline, seen from the plaza.",
        "It moves on as the loading does, and the MW only appears once everything is in.",
        "Outside, look for the three peaks: the wing, the arch over the entrance and the slab with the MW.",
      ],
      drawing: {
        name: "The front of the building in outline",
        description: "Three peaks over the line of the ground. On the left, the wing; in the middle, the arch with the door; on the right, the slab, the tallest, with the MW in orange.",
      },
    },
    {
      title: "In three dimensions",
      lines: [
        "The same shape, now with depth: the arch in front, the wing on the left and the slab, the tallest, on the right.",
        "Rick keeps the measurements in a single file, and the building, the ground you walk on and this drawing all come from it.",
        "From the side, out in the plaza, you can check it: the arch comes further forward than the wing and the slab.",
      ],
      drawing: {
        name: "The building in three dimensions",
        description: "The same front seen from a little above and to the left, its roofs going back, with the terrace and the steps before it.",
      },
    },
    {
      title: "The open miniature",
      lines: [
        "The miniature next to you uses these same measurements, at a scale of 1:24.",
        "Opened, it shows five trays inside the arch, one for each floor.",
        "The one you point at comes forward.",
      ],
      drawing: {
        name: "The miniature of the building, open",
        description: "The same building without the front of the arch. In the opening there are five trays, one over another, and the middle one is drawn forward, in orange.",
      },
    },
  ],
  question: "Want to see how an idea becomes a project?",
  route: (floor) => `Show the way to ${floor}`,
};
