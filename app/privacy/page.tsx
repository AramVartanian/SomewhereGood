import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import type { ReactNode } from "react";
import { contactEmail, PRIVACY_LAST_UPDATED } from "@/lib/legal";
import { LINKS, MAKER } from "@/lib/links";
import { formatDate } from "@/lib/results/format";

export const metadata: Metadata = pageMetadata({
  title: "Privacy",
  description:
    "What Somewhere Good stores when you plan, which services process it, how long it is kept and how to have it deleted.",
  path: "/privacy",
});

interface Block {
  id: string;
  title: string;
  body: ReactNode;
}

const STRONG = "font-semibold text-ink";

/** How long each kind of data is kept. */
const RETENTION: readonly [string, string][] = [
  ["A plan you made", "30 days after the last change, or one year once you save it"],
  ["A shared link", "30 days"],
  ["Place details from Google (names, ratings, hours, photos)", "At most one hour"],
  ["The visit cookie (sg_sid)", "One year"],
  ["Rate limit counters with your IP address", "The length of the limit window, at most one day"],
  ["The request log and usage events", "Until deleted; deleting a plan removes its text from the log"],
  ["Lists in your browser", "Until you clear your browser storage"],
];

const BLOCKS: Block[] = [
  {
    id: "controller",
    title: "Who is responsible",
    body: (
      <p>
        Somewhere Good is a personal project by {MAKER}: built and run by one person to explore how a planning agent works and how to evaluate it. It is not a
        company and sells nothing. How to reach me about your data is at the end of this page.
      </p>
    ),
  },
  {
    id: "data",
    title: "What is processed",
    body: (
      <ul>
        <li>
          <strong className={STRONG}>What you ask for.</strong> Your request text, the settings you chose (who, how many, budget, day, distance) and the city. The day, group size
          and amount you type are read from your text by fixed rules, without a model call.
        </li>
        <li>
          <strong className={STRONG}>Your plans.</strong> The plan the agent made, the changes you asked for, its replies and the Google ids of the places, stored under a long
          random address.
        </li>
        <li>
          <strong className={STRONG}>Shared links.</strong> An outline of the plan without your request text, chat or settings. Anyone with the link can open it, and it cannot be
          guessed.
        </li>
        <li>
          <strong className={STRONG}>Technical data.</strong> Your IP address, to limit how often one visitor can use costly features, and one cookie with a random visit id.
        </li>
        <li>
          <strong className={STRONG}>Usage events.</strong> Which pages and features were used, with the visit id. Events never contain your request text or the address of your
          plan.
        </li>
      </ul>
    ),
  },
  {
    id: "purposes",
    title: "Why, and on what basis",
    body: (
      <ul>
        <li>To make, keep and show your plans, because you asked for them (Art. 6(1)(b) GDPR).</li>
        <li>To keep the service safe and affordable with rate limits, and to see what works so it can be improved (legitimate interest, Art. 6(1)(f) GDPR).</li>
        <li>Nothing is used for advertising, sold, or used to build a profile of you.</li>
      </ul>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and browser storage",
    body: (
      <>
        <p>
          The site sets one cookie, <code>sg_sid</code>, with a random number. It is not readable by scripts on the page and is used only to group the steps of one visit. There are
          no advertising or tracking cookies. Page views are counted with Vercel Web Analytics, which uses no cookies.
        </p>
        <p>
          Your list of plans and the places you gave a heart are kept in your browser&rsquo;s local storage. While a tab is open, the open plan and your last request are kept in
          session storage (for example <code>sg:plan-state</code>) and are gone when the tab closes.
        </p>
      </>
    ),
  },
  {
    id: "services",
    title: "Who receives data",
    body: (
      <>
        <p>These services run Somewhere Good on my behalf. Each gets only what it needs for its part.</p>
        <ul>
          <li>
            <strong className={STRONG}>Vercel</strong> (hosting, page view counts)
          </li>
          <li>
            <strong className={STRONG}>Neon</strong> (database for the request log and events)
          </li>
          <li>
            <strong className={STRONG}>Upstash</strong> (saved plans, shared links, rate limits, short caches)
          </li>
          <li>
            <strong className={STRONG}>The model provider</strong> (Nebius Token Factory, Anthropic or OpenAI, whichever the site uses at the time) receives your request and
            settings to write the plan.
          </li>
          <li>
            <strong className={STRONG}>Google</strong> (Places, Routes, Weather and the map). Your browser loads the map and place photos from Google directly, so Google sees your
            IP address for those.
          </li>
        </ul>
        <p>
          Some of these providers are based in the United States or process data there. When you open a restaurant&rsquo;s booking page through Reserve, you are on that
          restaurant&rsquo;s site and its own privacy rules apply.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long it is kept",
    body: (
      <div className="mt-3 overflow-x-auto rounded-card border border-line bg-paper">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">How long each kind of data is kept</caption>
          <tbody>
            {RETENTION.map(([what, how]) => (
              <tr key={what} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-4 py-3 align-top font-medium text-ink">
                  {what}
                </th>
                <td className="px-4 py-3 align-top text-muted">{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>
          You can ask what is stored about you, and have it corrected or deleted. You can object to processing based on legitimate interest, restrict it, and ask for your data in a
          portable form. You can also complain to a data protection authority.
        </p>
        <p>
          You can delete your own plans at any time on the Your plans page. Plans are linked to a random visit id, not to your name, so please include the address of a plan when
          you write.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <main className="mx-auto max-w-[760px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">Privacy</h1>
      <p className="mt-3 text-sm text-muted">Last updated {formatDate(PRIVACY_LAST_UPDATED)}</p>
      <p className="mt-5 text-base text-ink">
        This notice explains what personal data Somewhere Good processes, why, who receives it, how long it is kept, and what your rights are. It describes what the site does
        today.
      </p>
      <div className="[&_p]:mt-3 [&_code]:rounded [&_code]:bg-red-soft [&_code]:px-1 [&_code]:text-sm [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 text-base text-muted">
        {BLOCKS.map((block) => (
          <section key={block.id} aria-labelledby={block.id} className="mt-10">
            <h2 id={block.id} className="t-heading">
              {block.title}
            </h2>
            {block.body}
          </section>
        ))}
        <section aria-labelledby="contact" className="mt-10">
          <h2 id="contact" className="t-heading">
            Contact
          </h2>
          {email ? (
            <p>
              For questions about your data or to use your rights, write to{" "}
              <a href={`mailto:${email}`} className="text-red underline underline-offset-2">
                {email}
              </a>
              .
            </p>
          ) : (
            <p>
              For questions about your data or to use your rights, message me on{" "}
              <a href={LINKS.linkedin} className="text-red underline underline-offset-2" target="_blank" rel="noopener noreferrer">
                LinkedIn
              </a>
              .
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
