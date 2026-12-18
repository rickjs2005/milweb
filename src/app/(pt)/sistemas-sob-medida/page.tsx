import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("sistemas-sob-medida", "pt");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="sistemas-sob-medida" locale="pt" />;
}
