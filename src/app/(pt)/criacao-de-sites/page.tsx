import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("criacao-de-sites", "pt");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="criacao-de-sites" locale="pt" />;
}
