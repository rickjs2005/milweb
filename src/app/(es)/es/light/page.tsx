import { LightPage, lightMetadata, lightViewport } from "@/components/light/LightPage";

export const metadata = lightMetadata("es");
export const viewport = lightViewport;

export default function Light() {
  return <LightPage locale="es" />;
}
