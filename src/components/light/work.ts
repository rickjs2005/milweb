import { CLIPS, worksOf, type Clip, type Work } from "@/data/portfolio";

/**
 * Work made for a client, as the data says it: a client (named or not), or a status that calls
 * it a commercial proposal, a pre-sale demo or a client won from a demo. The light site writes
 * these statuses in Portuguese first, so that is the one read.
 */
const FOR_CLIENTS = /proposta comercial|pré-venda|cliente/i;
export const isForClients = (work: Work) => work.client !== null || FOR_CLIENTS.test(work.status?.pt ?? "");

/** The projects made for clients, in the order the projects floor hangs them. */
export const CLIENT_WORK: readonly Work[] = worksOf("projects").filter(isForClients);

/** The project the building itself features (it hangs in front of the lifts): the page's spotlight. */
export const FEATURED_WORK: Work | null = worksOf("projects").find((work) => work.featured) ?? null;

/** The films made with those projects (each work names its own), in the programme's order. */
export const CLIENT_FILMS: readonly Clip[] = CLIPS.filter((clip) => CLIENT_WORK.some((work) => work.films.includes(clip.slug)));

