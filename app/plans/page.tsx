import type { Metadata } from "next";
import { Bookmark, Clock, MonitorSmartphone } from "lucide-react";
import { ListPage, type ListNote } from "@/components/plans/ListPage";
import { PlansList } from "@/components/plans/PlansList";

export const metadata: Metadata = { title: "Your plans", robots: { index: false } };

const NOTES: readonly ListNote[] = [
  { Icon: Clock, title: "Every plan is kept", text: "Each plan you make lands here by itself and stays for 30 days after you last changed it." },
  { Icon: Bookmark, title: "Save keeps it a year", text: "Tap the bookmark on a plan to keep it for a year. Tap it again to undo." },
  {
    Icon: MonitorSmartphone,
    title: "It lives in this browser",
    text: "Closing the tab or the app keeps it. Clearing your browsing data or a private window does not. Share a plan to open it on another phone.",
  },
];

export default function PlansPage() {
  return (
    <ListPage title="Your plans" intro="Every plan you make, kept for you. No account and nothing to sign up for." notes={NOTES}>
      <PlansList />
    </ListPage>
  );
}
