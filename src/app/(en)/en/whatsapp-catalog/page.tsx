import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("catalogo-whatsapp", "en");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="catalogo-whatsapp" locale="en" />;
}
