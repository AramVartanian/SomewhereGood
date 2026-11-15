import { FlowQuiz } from "@/components/quiz/FlowQuiz";

/** Version B: the start page is the click-through flow. */
export default function Home() {
  return (
    <>
      <p className="mx-auto max-w-[880px] px-5 pt-4 font-serif text-xl text-red sm:pt-8">
        Your people <em className="italic">&amp;</em> the perfect plan.
      </p>
      <FlowQuiz />
    </>
  );
}
