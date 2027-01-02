"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Lightbulb,
  Sparkles,
  X,
} from "lucide-react";
import {
  CONTEXTUAL_TUTORIAL_TIPS,
  ONBOARDING_TOUR_STEPS,
  loadTutorialState,
  saveTutorialState,
  type TutorialEventId,
  type TutorialStorageState,
} from "@/presentation/lib/tutorial-catalog";
import type { GameTab } from "@/presentation/stores/game-store";

interface TutorialOverlayProps {
  readonly activeTab: GameTab;
  readonly onNavigateTab: (tab: GameTab) => void;
  readonly manualTourNonce: number;
  readonly hasPendingInterview: boolean;
  readonly hasActiveStadiumConstruction: boolean;
}

export function TutorialOverlay({
  activeTab,
  onNavigateTab,
  manualTourNonce,
  hasPendingInterview,
  hasActiveStadiumConstruction,
}: TutorialOverlayProps) {
  const [state, setState] = useState<TutorialStorageState>(() => ({
    onboardingCompleted: true,
    tipsEnabled: true,
    seenEvents: {},
  }));
  const [hydrated, setHydrated] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [activeTipId, setActiveTipId] = useState<TutorialEventId | null>(null);

  useEffect(() => {
    const loaded = loadTutorialState();
    setState(loaded);
    setHydrated(true);
    if (!loaded.onboardingCompleted && loaded.tipsEnabled) {
      setTourStep(0);
      setTourOpen(true);
    }
  }, []);

  useEffect(() => {
    if (manualTourNonce <= 0) return;
    setTourStep(0);
    setTourOpen(true);
  }, [manualTourNonce]);

  const tryShowTip = (eventId: TutorialEventId) => {
    setState((prev) => {
      if (!prev.tipsEnabled || prev.seenEvents[eventId]) return prev;
      const next: TutorialStorageState = {
        ...prev,
        seenEvents: { ...prev.seenEvents, [eventId]: true },
      };
      saveTutorialState(next);
      setActiveTipId(eventId);
      return next;
    });
  };

  // Listen for imperative tutorial events emitted from MatchLiveModal etc.
  useEffect(() => {
    if (!hydrated) return;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<TutorialEventId>).detail;
      if (detail && detail in CONTEXTUAL_TUTORIAL_TIPS) {
        tryShowTip(detail);
      }
    };
    window.addEventListener("brasfoot:tutorial-event", handler);
    return () => window.removeEventListener("brasfoot:tutorial-event", handler);
  }, [hydrated]);

  // First-time tab visits (only after onboarding tour closes)
  useEffect(() => {
    if (!hydrated || tourOpen || !state.tipsEnabled) return;
    const tabMap: Partial<Record<GameTab, TutorialEventId>> = {
      squad: "first_tab_squad",
      finances: "first_tab_finances",
      market: "first_tab_market",
      club_youth: "first_tab_youth",
      inbox: "first_tab_inbox",
    };
    const eventId = tabMap[activeTab];
    if (eventId) {
      tryShowTip(eventId);
    }
  }, [activeTab, hydrated, tourOpen, state.tipsEnabled]);

  // First-time press interview & stadium construction events
  useEffect(() => {
    if (!hydrated || tourOpen || !state.tipsEnabled) return;
    if (hasActiveStadiumConstruction && !state.seenEvents.first_stadium_construction) {
      tryShowTip("first_stadium_construction");
    } else if (hasPendingInterview && !state.seenEvents.first_press_interview) {
      tryShowTip("first_press_interview");
    }
  }, [
    hydrated,
    tourOpen,
    state.tipsEnabled,
    state.seenEvents.first_press_interview,
    state.seenEvents.first_stadium_construction,
    hasPendingInterview,
    hasActiveStadiumConstruction,
  ]);

  const finishTour = (disableTips = false) => {
    setTourOpen(false);
    setState((prev) => {
      const next: TutorialStorageState = {
        ...prev,
        onboardingCompleted: true,
        tipsEnabled: disableTips ? false : prev.tipsEnabled,
      };
      saveTutorialState(next);
      return next;
    });
  };

  const disableAllTips = () => {
    setActiveTipId(null);
    setState((prev) => {
      const next: TutorialStorageState = {
        ...prev,
        onboardingCompleted: true,
        tipsEnabled: false,
      };
      saveTutorialState(next);
      return next;
    });
  };

  const currentStep = ONBOARDING_TOUR_STEPS[tourStep] ?? ONBOARDING_TOUR_STEPS[0]!;
  const activeTip = activeTipId ? CONTEXTUAL_TUTORIAL_TIPS[activeTipId] : null;
  const isLastStep = tourStep === ONBOARDING_TOUR_STEPS.length - 1;

  return (
    <>
      {/* Onboarding Tour Modal */}
      {tourOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          style={{ backgroundColor: "rgba(2, 6, 23, 0.8)" }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[var(--accent-primary)]" />
                <span className="text-xs font-black uppercase tracking-wider text-[var(--accent-primary)]">
                  Guia do Treinador
                </span>
              </div>
              <button
                type="button"
                onClick={() => finishTour(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                aria-label="Fechar tutorial"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex gap-1">
                {ONBOARDING_TOUR_STEPS.map((s, idx) => (
                  <div
                    key={s.id}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      idx <= tourStep ? "bg-[var(--accent-primary)]" : "bg-[var(--bg-elevated)]"
                    }`}
                  />
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                  {currentStep.subtitle}
                </p>
                <h2 className="text-xl font-black text-[var(--text-primary)]">
                  {currentStep.title}
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {currentStep.description}
                </p>
              </div>

              <ul className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
                {currentStep.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="text-[var(--text-primary)]">{b}</span>
                  </li>
                ))}
              </ul>

              {currentStep.targetTab && currentStep.targetTab !== activeTab && (
                <button
                  type="button"
                  onClick={() => {
                    if (currentStep.targetTab) onNavigateTab(currentStep.targetTab);
                  }}
                  className="text-xs font-bold text-[var(--accent-secondary)] hover:underline"
                >
                  Ir para esta tela agora →
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-5 py-3">
              <button
                type="button"
                onClick={() => finishTour(true)}
                className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Não mostrar dicas automáticas
              </button>

              <div className="flex items-center gap-2">
                {tourStep > 0 && (
                  <button
                    type="button"
                    onClick={() => setTourStep((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold hover:border-[var(--accent-primary)]/60"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isLastStep) finishTour(false);
                    else setTourStep((p) => Math.min(ONBOARDING_TOUR_STEPS.length - 1, p + 1));
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-black text-[var(--accent-contrast)] hover:opacity-90"
                >
                  {isLastStep ? "Começar Carreira!" : "Próximo"}
                  {!isLastStep && <ArrowRight className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Non-intrusive Contextual First-Event Tip Card */}
      {!tourOpen && activeTip && (
        <div className="fixed bottom-4 right-4 z-[70] w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-amber-400/50 bg-[var(--bg-surface)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-amber-400/30 bg-amber-500/15 px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
              <Lightbulb className="h-3.5 w-3.5" />
              {activeTip.badge}
            </span>
            <button
              type="button"
              onClick={() => setActiveTipId(null)}
              className="rounded p-0.5 text-amber-200 hover:bg-amber-400/20"
              aria-label="Fechar dica"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5 p-3.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">{activeTip.title}</p>
            <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
              {activeTip.bullets.map((b) => (
                <li key={b} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={disableAllTips}
                className="text-[10px] font-semibold text-[var(--text-secondary)] hover:underline"
              >
                Desativar dicas
              </button>
              <button
                type="button"
                onClick={() => setActiveTipId(null)}
                className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:opacity-90"
              >
                Entendi!
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

