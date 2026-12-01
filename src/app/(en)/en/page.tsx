import { HomePage, homeMetadata } from "@/components/experience/HomePage";

export const metadata = homeMetadata("en");

export default function Home() {
  return <HomePage locale="en" />;
}
