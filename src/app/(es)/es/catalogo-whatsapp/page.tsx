import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("catalogo-whatsapp", "es");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="catalogo-whatsapp" locale="es" />;
}
