import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("loja-virtual", "pt");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="loja-virtual" locale="pt" />;
}
