import type { Metadata } from "next";
import type { ReactNode } from "react";
import { contactEmail, PRIVACY_LAST_UPDATED } from "@/lib/legal";
import { formatDate } from "@/lib/results/format";

export const metadata: Metadata = {
  title: "Privacy | Somewhere Good",
  description: "What Somewhere Good stores when you plan, which services process it, and how to reach us.",
};

interface Block {
  id: string;
  title: string;
  body: ReactNode;
}

const BLOCKS: Block[] = [
  {
    id: "plans",
    title: "When you plan",
    body: (
      <>
        <p>
          Your request text, the settings you chose (who, how many, budget, day, distance, energy), the city and the plan we made are saved on our server for every plan and every change you ask for in the chat. They are linked to an anonymous visit id (see below), not to a name or an email. A failed plan is saved too, with an error code.
        </p>
        <p>We do not delete these records automatically yet. Our team can read them in a password-protected area to see what works and what does not.</p>
        <p>For one hour your request and the plan are also kept in a short-lived cache, so that a change you ask for can build on the plan you see.</p>
        <p>
          The day, the group size and the amount per person you type are read from your text by fixed rules, in your browser and on our server, without a model call. What was read is shown under the text field and in the settings, where you can change it.
        </p>
      </>
    ),
  },
  {
    id: "shared-links",
    title: "Shared links",
    body: (
      <>
        <p>
          When you tap Share, we store an outline of the plan under a random link for 30 days: its title, the section headings, our short notes on each place, the timeline labels and times, the day, the city and the Google ids of the places. Sharing the same plan again gives the same link.
        </p>
        <p>
          The shared record does not hold your request text, the chat, your settings, your visit id or any place details from Google such as names, addresses, ratings, hours or photos. Anyone with the link can open it, and it cannot be guessed. When it is opened, our server reads the places&rsquo; current details from Google by their ids and keeps them in a cache for at most one hour.
        </p>
      </>
    ),
  },
  {
    id: "visit-id",
    title: "The visit id",
    body: (
      <p>
        On your first visit we set one cookie, called sg_sid, with a random number. It lasts a year and is not readable by scripts on the page. We use it to group the steps of one visit and for nothing else. It is the only cookie our own code sets for visitors.
      </p>
    ),
  },
  {
    id: "events",
    title: "What we count",
    body: (
      <>
        <p>
          When you use the site, your browser sends small events to us: a page was opened, a plan was shown, a card link was tapped, a place was pinned, a plan was rated. Each event has a name, the page path, the campaign tags in the link if there were any (utm), the id of the plan or place it is about, and the visit id. Events never contain your request text.
        </p>
        <p>Separately, the site uses Vercel Web Analytics to count page views.</p>
      </>
    ),
  },
  {
    id: "personal",
    title: "The personal plan form",
    body: (
      <p>
        If you ask for a personal plan, we save the name, email, visit date and notes you type, together with your original request and the plan you were looking at, so our team can make your plan and write back. No payment is taken on the form. Please do not put anything in the notes that you do not want our team to read.
      </p>
    ),
  },
  {
    id: "newsletter",
    title: "The newsletter",
    body: (
      <p>
        The newsletter form on our About page sends what you type (your email address, first name, what makes planning harder for you and, if you add it, your birthday) straight from your browser to Mailchimp, which runs our newsletter list; it does not pass through our server. Mailchimp then opens its own page to confirm the sign-up, and its privacy notice applies there. Every newsletter has a link to unsubscribe.
      </p>
    ),
  },
  {
    id: "browser",
    title: "What stays in your browser",
    body: (
      <>
        <p>
          While a tab is open, your last request and the plan you sent to the personal form are kept in your browser&rsquo;s session storage, so a reload works and the form can be filled in. It is cleared when you close the tab. We do not use local storage.
        </p>
        <p>
          The open plan is kept there too, under sg:plan-state: the plans you were shown, the chat, your settings and the places you pinned, so Reload and Back show them again without asking the planner. It stays in your browser only, is not sent to us, is used for up to 55 minutes and is gone when the tab closes.
        </p>
      </>
    ),
  },
  {
    id: "ip",
    title: "Your IP address",
    body: (
      <p>
        We use your IP address to limit how often one visitor can ask for plans, photos and other costly actions. The counters are kept in Upstash for the length of the limit window, at most a day. We do not write the address into our own tables of plans, events or requests. Our hosting provider sees it as part of serving the site.
      </p>
    ),
  },
  {
    id: "services",
    title: "Who receives data",
    body: (
      <>
        <p>We use these services to run Somewhere Good. Each gets only what it needs for its part.</p>
        <ul>
          <li>
            <strong className="font-semibold text-ink">Vercel</strong> hosts the site and counts page views.
          </li>
          <li>
            <strong className="font-semibold text-ink">Neon</strong> holds our database: plans, events and personal plan requests.
          </li>
          <li>
            <strong className="font-semibold text-ink">Upstash</strong> holds the rate limit counters, short-lived caches (up to one hour for plans, places, routes and weather; up to 30 days for the coordinates of a city or area) and shared links for 30 days.
          </li>
          <li>
            <strong className="font-semibold text-ink">Anthropic</strong> runs the model that writes the plan. It receives your request text, your settings, and the place and weather data the planner looks up.
          </li>
          <li>
            <strong className="font-semibold text-ink">Google</strong> supplies the places (Places), the walking and transit times (Routes) and the weather. Our server sends the search words the planner chose and coordinates. Your browser also talks to Google directly to draw the map and to load place photos, so Google sees your IP address for those.
          </li>
          <li>
            <strong className="font-semibold text-ink">Mailchimp</strong> runs the newsletter sign-up form and the list, only if you choose to subscribe.
          </li>
        </ul>
        <p>
          When you tap Reserve, our server reads the restaurant&rsquo;s own website to find which booking system it uses, and the link then opens the restaurant&rsquo;s booking page with the day and, where that system allows it, the group size filled in. After that you are on the restaurant&rsquo;s site and its own rules apply.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <main className="mx-auto max-w-[680px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">Privacy</h1>
      <p className="mt-3 text-sm text-muted">Last updated {formatDate(PRIVACY_LAST_UPDATED)}</p>
      <p className="mt-5 text-base text-ink">
        Somewhere Good plans days out with real places. This page says what the site stores while it does that, in plain words. It describes what the code does today.
      </p>
      <div className="[&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 text-base text-muted">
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
            Questions and your data
          </h2>
          {email ? (
            <p>
              To see, correct or delete what we hold about you, write to{" "}
              <a href={`mailto:${email}`} className="text-red underline underline-offset-2">
                {email}
              </a>
              . Tell us the plan link or the email you used, so we can find it. A plan is linked to a visit id and not to a name, so we may not be able to find one without that.
            </p>
          ) : (
            <p>The contact address for questions about your data will be published here.</p>
          )}
        </section>
      </div>
    </main>
  );
}
