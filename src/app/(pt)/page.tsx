import { HomePage, homeMetadata } from "@/components/experience/HomePage";

export const metadata = homeMetadata("pt");

export default function Home() {
  return <HomePage locale="pt" />;
}
