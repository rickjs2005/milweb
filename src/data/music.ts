/**
 * The building's music: one recording, streamed from `public/` and looped under everything the
 * building does, credited as its licence asks (in the corner menu and in the text version).
 */
export interface Music {
  /** Where the file is served from, e.g. "/audio/music/name.m4a". */
  readonly src: string;
  readonly title: string;
  readonly author: string;
  /** The licence's short name, e.g. "CC BY 4.0"; "" for a recording in the public domain. */
  readonly licence: string;
  /** The licence's own text, linked from its name; "" when there is none. */
  readonly licenceUrl: string;
  /** Where the recording and its licence can be checked. */
  readonly url: string;
}

/**
 * 4 Dec 2026, Rick: "a music when you go into the building, calm and relaxing". Electric piano,
 * bass, drums and synth at 72 beats a minute ("calming, relaxed", in its author's catalogue), by
 * Kevin MacLeod, under CC BY 4.0: free for any use, the credit is the price. The file is the
 * original MP3 less its last four seconds of silence, so the loop does not wait on them, as AAC
 * at 128 kb/s.
 */
export const MUSIC: Music | null = {
  src: "/audio/music/late-night-radio.m4a",
  title: "Late Night Radio",
  author: "Kevin MacLeod (incompetech.com)",
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  url: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN2100003",
};
