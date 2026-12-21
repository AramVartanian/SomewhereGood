import type { Metadata } from "next";
import { ListPage } from "@/components/plans/ListPage";
import { PlacesList } from "@/components/plans/PlacesList";

export const metadata: Metadata = { title: "Your places | Somewhere Good", robots: { index: false } };

export default function PlacesPage() {
  return (
    <ListPage title="Your places" intro="Places you gave a heart. This list lives in this browser, there is no account.">
      <PlacesList />
    </ListPage>
  );
}
