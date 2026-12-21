import { StartHero } from "@/components/landing/StartHero";
import { HOME_CONTAINER } from "@/lib/layout";

/** The start page lies directly on the city photo: a headline, one bar, and the questions as the second way in. */
export default function Home() {
  return (
    <main className={`${HOME_CONTAINER} flex min-h-[calc(100svh-7.5rem)] flex-col pb-[8svh] pt-[12svh] sm:pt-[14svh] text-center text-white`}>
      <StartHero />
    </main>
  );
}
