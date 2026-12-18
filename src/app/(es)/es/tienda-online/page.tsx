import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("loja-virtual", "es");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="loja-virtual" locale="es" />;
}
