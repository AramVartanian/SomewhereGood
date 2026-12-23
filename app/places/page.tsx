import type { Metadata } from "next";
import { Heart, MonitorSmartphone, Pin } from "lucide-react";
import { ListPage, type ListNote } from "@/components/plans/ListPage";
import { PlacesList } from "@/components/plans/PlacesList";

export const metadata: Metadata = { title: "Your places", robots: { index: false } };

const NOTES: readonly ListNote[] = [
  { Icon: Heart, title: "Give a place a heart", text: "In any plan, the heart on a place keeps it here, up to 40 places." },
  { Icon: Pin, title: "The agent keeps it in", text: "When you change that plan, a place with a heart stays in it." },
  {
    Icon: MonitorSmartphone,
    title: "It lives in this browser",
    text: "Closing the tab or the app keeps the list. Clearing your browsing data or a private window does not.",
  },
];

export default function PlacesPage() {
  return (
    <ListPage title="Your places" intro="The places you liked, by city, with a quick way to plan a day around any of them." notes={NOTES}>
      <PlacesList />
    </ListPage>
  );
}
