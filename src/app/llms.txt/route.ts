import { llmsText } from "@/lib/llms";

/** /llms.txt: the building in Markdown, for a language model reading the site (see lib/llms.ts). Written at build time. */
export function GET() {
  return new Response(llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
