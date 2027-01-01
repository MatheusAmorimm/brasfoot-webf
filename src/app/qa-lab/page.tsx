import { notFound } from "next/navigation";
import { QaHubView } from "@/presentation/components/qa/qa-hub-view";

export const dynamic = "force-dynamic";

export default function QaLabPage() {
  if (
    process.env.NODE_ENV !== "development" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.VERCEL_ENV)
  ) {
    notFound();
  }
  return <QaHubView />;
}
