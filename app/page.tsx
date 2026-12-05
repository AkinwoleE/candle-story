import { LandingPage } from "@/components/landing/LandingPage";
import { loadFeaturedStory } from "@/lib/featured";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const story = await loadFeaturedStory();
  return <LandingPage story={story} />;
}
