import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("landing-pages", "pt");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="landing-pages" locale="pt" />;
}
