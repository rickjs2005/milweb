import { lightViewport, ServicePage, serviceMetadata } from "@/components/light/ServicePage";

export const metadata = serviceMetadata("sistemas-sob-medida", "en");
export const viewport = lightViewport;

export default function Service() {
  return <ServicePage slug="sistemas-sob-medida" locale="en" />;
}
