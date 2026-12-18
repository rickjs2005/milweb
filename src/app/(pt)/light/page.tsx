import { LightPage, lightMetadata, lightViewport } from "@/components/light/LightPage";

export const metadata = lightMetadata("pt");
export const viewport = lightViewport;

export default function Light() {
  return <LightPage locale="pt" />;
}
