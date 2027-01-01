"use client";

import { useState } from "react";
import { MonitorPlay, Play } from "lucide-react";
import type { Club, TicketPriceTier } from "@/domain/entities/club";
import type { AttackFocus, ClimateZone, MarkingStyle, TacticalFormation, TacticalMentality } from "@/domain/types/enums";
import {
  LivePenaltyModal,
  type ActivePenaltyPrompt,
} from "@/presentation/components/match/live-penalty-modal";
import { VarDramaticOverlay } from "@/presentation/components/match/var-dramatic-overlay";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";
import type { VarCeremonyData } from "@/presentation/lib/var-ceremony";

const QA_CLUB: Club = {
  id: "qa-var-club",
  regionId: "qa-bra",
  leagueId: null,
  stateCode: "SP",
  slug: "juventus-sp",
  assetKey: "juventussp_bra",
  name: "Juventus-SP",
  primaryColor: "#6d1b3b",
  secondaryColor: "#ffffff",
  stadiumName: "Rua Javari",
  stadiumCapacity: 15_000,
  stadiumNamingRights: null,
  pitchCondition: 90,
  coachName: "Treinador QA",
  reputation: 70,
  youthLevel: 70,
  cohesion: 75,
  finances: { balance: 10_000_000, totalDebt: 0, monthlyWageBill: 250_000, missedPayments: 0, transferbanUntil: null, ffpPointsDeducted: 0 },
  tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
};

const OPP_CLUB: Club = { ...QA_CLUB, id: "qa-var-opp", slug: "rival", assetKey: "corinthians_bra", name: "Rival FC", primaryColor: "#1e293b", secondaryColor: "#38bdf8" };

const MOCK_KICKER = {
  id: "vk-1",
  clubId: "qa-var-club",
  name: "Atacante QA",
  age: 24,
  nationalityCode: "BRA",
  primaryPosition: "ATA" as const,
  secondaryPositions: [] as const,
  preferredFoot: "right" as const,
  attributes: { kind: "outfield" as const, pace: 82, shooting: 84, passing: 72, dribbling: 80, defending: 34, physical: 76 },
  overall: 80,
  potential: 84,
  playStyles: ["clinical_finisher" as const],
  marketValue: 4_000_000,
  wage: 60_000,
  contractEndDate: "2029-12-31",
  releaseClauseDomestic: null,
  releaseClauseInternational: null,
  morale: 84,
  stamina: 92,
  injuredUntil: null,
  suspendedMatches: 0,
  isYouth: false,
  isStarter: true,
  seasonsAtClub: 2,
  seasonStats: { appearances: 0, minutesPlayed: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, goalsConceded: 0, ratingSum: 0, ratingCount: 0, bestGoalScore: 0 },
  loanFromClubId: null,
};

export function VarMatchQaScreen() {
  const [ceremony, setCeremony] = useState<VarCeremonyData | null>(null);
  const [chainPenaltySide, setChainPenaltySide] = useState<"for" | "against" | null>(null);
  const [penaltyPrompt, setPenaltyPrompt] = useState<ActivePenaltyPrompt | null>(null);

  const [homeOvr, setHomeOvr] = useState(78);
  const [awayOvr, setAwayOvr] = useState(74);
  const [formation, setFormation] = useState<TacticalFormation>("4-3-3");
  const [mentality, setMentality] = useState<TacticalMentality>("attacking");
  const [markingStyle, setMarkingStyle] = useState<MarkingStyle>("heavy");
  const [attackFocus, setAttackFocus] = useState<AttackFocus>("wings");
  const [pitchCondition, setPitchCondition] = useState(90);
  const [ticketPriceTier, setTicketPriceTier] = useState<TicketPriceTier>("normal");
  const [climateZone, setClimateZone] = useState<ClimateZone>("tropical");
  const [month, setMonth] = useState(2);
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  const triggerVar = (
    decision: VarCeremonyData["decision"],
    focusKind: VarCeremonyData["focusKind"],
    title: string,
    detail: string,
    chain?: "for" | "against",
  ) => {
    setChainPenaltySide(chain ?? null);
    setCeremony({
      id: `qa-var-${Date.now()}`,
      decision,
      focusKind,
      reviewMinute: 67,
      verdictMinute: 68,
      clubId: chain === "against" ? OPP_CLUB.id : QA_CLUB.id,
      reviewDescription: `Revisão em andamento: ${title}`,
      verdictDescription: detail,
      isRedCard: decision === "foul_card",
    });
  };

  const simulate = async () => {
    setLoading(true);
    try {
      const res = await runQaScenarioApi({
        scenario: "match_simulation",
        homeOvr,
        awayOvr,
        formation,
        mentality,
        markingStyle,
        attackFocus,
        pitchCondition,
        ticketPriceTier,
        climateZone,
        month,
        seed: Math.floor(Math.random() * 999_999) + 1,
      });
      setSimResult({ summary: res.summary, ...res.data });
    } finally {
      setLoading(false);
    }
  };

  const events = (simResult?.events as Array<{ minute: number; type: string; description: string }> | undefined) ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
          1. Cerimônia Dramática do VAR (Overlay Real)
        </h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => triggerVar("goal_disallowed", "offside_line", "Impedimento milimétrico", "GOL ANULADO por impedimento!")} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2 text-xs font-bold text-rose-200">
            <MonitorPlay className="h-4 w-4" /> Gol Anulado (Impedimento)
          </button>
          <button type="button" onClick={() => triggerVar("goal_confirmed", "goal_line", "Checagem de gol", "GOL CONFIRMADO pelo VAR!")} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-2 text-xs font-bold text-emerald-200">
            Gol Confirmado
          </button>
          <button type="button" onClick={() => triggerVar("penalty_awarded", "penalty_box", "Toque de mão na área", "PÊNALTI A FAVOR! Abrindo cobrança...", "for")} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950">
            VAR → Pênalti A Favor
          </button>
          <button type="button" onClick={() => triggerVar("penalty_awarded", "penalty_box", "Puxão dentro da área", "PÊNALTI CONTRA! Defenda a cobrança...", "against")} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-black text-white">
            VAR → Pênalti Contra
          </button>
          <button type="button" onClick={() => triggerVar("foul_card", "foul_replay", "Entrada violenta", "Falta grave confirmada — Cartão aplicado!")} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-600/30 border border-slate-400/40 px-3.5 py-2 text-xs font-bold text-slate-200">
            Falta Grave / Cartão
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-primary)]">
          2. Motor de Simulação de Partida (Backend)
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">OVR Casa: {homeOvr}</span>
            <input type="range" min={50} max={92} value={homeOvr} onChange={(e) => setHomeOvr(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">OVR Fora: {awayOvr}</span>
            <input type="range" min={50} max={92} value={awayOvr} onChange={(e) => setAwayOvr(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Gramado: {pitchCondition}%</span>
            <input type="range" min={25} max={100} value={pitchCondition} onChange={(e) => setPitchCondition(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Mês: {month}</span>
            <input type="range" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-full" />
          </label>
          <select value={formation} onChange={(e) => setFormation(e.target.value as TacticalFormation)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            {["4-3-3", "4-4-2", "3-5-2", "4-2-3-1", "5-3-2", "4-1-4-1"].map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <select value={mentality} onChange={(e) => setMentality(e.target.value as TacticalMentality)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="defensive">Defensiva</option>
            <option value="balanced">Equilibrada</option>
            <option value="attacking">Ofensiva</option>
          </select>
          <select value={markingStyle} onChange={(e) => setMarkingStyle(e.target.value as MarkingStyle)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="light">Marcação Leve</option>
            <option value="heavy">Marcação Pesada</option>
            <option value="very_heavy">Muito Pesada</option>
          </select>
          <select value={attackFocus} onChange={(e) => setAttackFocus(e.target.value as AttackFocus)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="wings">Pelas Laterais</option>
            <option value="center">Pelo Meio</option>
          </select>
          <select value={ticketPriceTier} onChange={(e) => setTicketPriceTier(e.target.value as TicketPriceTier)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="low">Ingresso Barato</option>
            <option value="normal">Ingresso Normal</option>
            <option value="high">Ingresso Caro</option>
            <option value="final">Ingresso Final</option>
          </select>
          <select value={climateZone} onChange={(e) => setClimateZone(e.target.value as ClimateZone)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="tropical">Tropical</option>
            <option value="nordic">Nórdico</option>
            <option value="temperate_atlantic">Temperado</option>
            <option value="arid">Árido</option>
          </select>
          <button type="button" disabled={loading} onClick={() => void simulate()} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-black text-[var(--accent-contrast)] disabled:opacity-50">
            <Play className="h-4 w-4" /> {loading ? "Simulando..." : "Simular Partida Agora"}
          </button>
        </div>

        {simResult && (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs">
            <p className="text-sm font-black text-[var(--accent-primary)]">{String(simResult.summary)}</p>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <div>xG: <strong>{String(simResult.homeXg)} x {String(simResult.awayXg)}</strong></div>
              <div>Posse: <strong>{String(simResult.homePossession)}%</strong></div>
              <div>Chutes: <strong>{String(simResult.homeShots)} x {String(simResult.awayShots)}</strong></div>
              <div>Público / Renda: <strong>{String(simResult.attendance)} / R$ {Number(simResult.gateRevenue).toLocaleString("pt-BR")}</strong></div>
            </div>
            <div className="max-h-56 space-y-1 overflow-y-auto border-t border-[var(--border-subtle)] pt-2">
              {events.map((ev, idx) => (
                <p key={idx} className="text-[11px] text-[var(--text-secondary)]">
                  <span className="font-mono font-bold text-[var(--accent-secondary)]">{ev.minute}&apos;</span> [{ev.type}] {ev.description}
                </p>
              ))}
            </div>
          </div>
        )}
      </section>

      {ceremony && (
        <VarDramaticOverlay
          ceremony={ceremony}
          club={ceremony.clubId === QA_CLUB.id ? QA_CLUB : OPP_CLUB}
          isUserTeam={ceremony.clubId === QA_CLUB.id}
          muted={false}
          onComplete={() => {
            const side = chainPenaltySide;
            setCeremony(null);
            setChainPenaltySide(null);
            if (side) {
              setPenaltyPrompt({
                key: `chain-${Date.now()}`,
                side,
                penaltyMinute: 68,
                isVar: true,
                originallyScored: false,
                originalOutcomeMinute: 69,
                originalOutcomeIndex: 0,
                originalScorerId: MOCK_KICKER.id,
              });
            }
          }}
        />
      )}

      {penaltyPrompt && (
        <LivePenaltyModal
          prompt={penaltyPrompt}
          userClub={QA_CLUB}
          opponentClub={OPP_CLUB}
          eligibleKickers={[MOCK_KICKER]}
          goalkeeper={null}
          captainId={null}
          muted={false}
          seedBase={Date.now() & 0xfffffff}
          onComplete={() => setPenaltyPrompt(null)}
        />
      )}
    </div>
  );
}

