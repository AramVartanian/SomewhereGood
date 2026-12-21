import type { Metadata } from "next";
import { ListPage } from "@/components/plans/ListPage";
import { PlansList } from "@/components/plans/PlansList";

export const metadata: Metadata = { title: "Your plans | Somewhere Good", robots: { index: false } };

export default function PlansPage() {
  return (
    <ListPage title="Your plans" intro="This list lives in this browser, there is no account. To open a plan somewhere else, share it.">
      <PlansList />
    </ListPage>
  );
}
