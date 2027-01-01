import { notFound } from "next/navigation";
import { QaLabShell } from "@/presentation/components/qa/qa-lab-shell";
import { getQaModuleBySlug } from "@/presentation/components/qa/qa-modules";
import { AudioQaScreen } from "@/presentation/components/qa/screens/audio-qa-screen";
import { AwardsBoardQaScreen } from "@/presentation/components/qa/screens/awards-board-qa-screen";
import { CalendarSeasonQaScreen } from "@/presentation/components/qa/screens/calendar-season-qa-screen";
import { ClimateQaScreen } from "@/presentation/components/qa/screens/climate-qa-screen";
import { EconomyQaScreen } from "@/presentation/components/qa/screens/economy-qa-screen";
import { PenaltiesQaScreen } from "@/presentation/components/qa/screens/penalties-qa-screen";
import { SecurityQaScreen } from "@/presentation/components/qa/screens/security-qa-screen";
import { TacticsQaScreen } from "@/presentation/components/qa/screens/tactics-qa-screen";
import { TransfersQaScreen } from "@/presentation/components/qa/screens/transfers-qa-screen";
import { VarMatchQaScreen } from "@/presentation/components/qa/screens/var-match-qa-screen";

interface QaModulePageProps {
  params: Promise<{ module: string }>;
}

export const dynamic = "force-dynamic";

export default async function QaModulePage({ params }: QaModulePageProps) {
  if (
    process.env.NODE_ENV !== "development" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.VERCEL_ENV)
  ) {
    notFound();
  }
  const { module: slug } = await params;
  const meta = getQaModuleBySlug(slug);
  if (!meta) notFound();

  const screen = (() => {
    switch (meta.slug) {
      case "penalties":
        return <PenaltiesQaScreen />;
      case "var-match":
        return <VarMatchQaScreen />;
      case "audio":
        return <AudioQaScreen />;
      case "climate":
        return <ClimateQaScreen />;
      case "tactics":
        return <TacticsQaScreen />;
      case "economy":
        return <EconomyQaScreen />;
      case "transfers":
        return <TransfersQaScreen />;
      case "calendar-season":
        return <CalendarSeasonQaScreen />;
      case "awards-board":
        return <AwardsBoardQaScreen />;
      case "security":
        return <SecurityQaScreen />;
    }
  })();

  return (
    <QaLabShell activeSlug={meta.slug} title={meta.title} subtitle={meta.description}>
      {screen}
    </QaLabShell>
  );
}

