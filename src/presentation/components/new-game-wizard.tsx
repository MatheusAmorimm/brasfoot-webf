"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, Play, Search, Shield, Sparkles, X } from "lucide-react";
import type {
  CatalogClubSummary,
  CatalogRegionSummary,
} from "@/application/dtos/catalog.dto";
import type { GameMode } from "@/domain/types/enums";
import { trimPlainText } from "@/presentation/lib/ui-validation";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CountryFlag } from "@/presentation/components/ui/asset-image";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { useGameStore } from "@/presentation/stores/game-store";

interface NewGameWizardProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const PRESETS: ReadonlyArray<{ label: string; codes: readonly string[] }> = [
  { label: "Brasil", codes: ["BRA"] },
  { label: "Brasil + Top 5 Europa", codes: ["BRA", "ING", "ESP", "ITA", "ALE", "FRA"] },
  { label: "América do Sul", codes: ["BRA", "ARG", "URU", "CHI", "COL", "PAR", "EQU", "PER", "BOL", "VEN"] },
  { label: "Top 5 Europa", codes: ["ING", "ESP", "ITA", "ALE", "FRA"] },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function NewGameWizard({ open, onClose }: NewGameWizardProps) {
  const router = useRouter();
  const createNewSave = useGameStore((s) => s.createNewSave);
  const loading = useGameStore((s) => s.loading);
  const storeError = useGameStore((s) => s.error);
  const clearMessages = useGameStore((s) => s.clearMessages);

  const [saveName, setSaveName] = useState("Minha Carreira 2027");
  const [managerName, setManagerName] = useState("Treinador");
  const [gameMode, setGameMode] = useState<GameMode>("classic");
  const [regions, setRegions] = useState<readonly CatalogRegionSummary[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<string[]>(["BRA", "ING", "ESP"]);
  const [clubCountry, setClubCountry] = useState("BRA");
  const [clubQuery, setClubQuery] = useState("");
  const [countryClubs, setCountryClubs] = useState<readonly CatalogClubSummary[]>([]);
  const [remoteSearchClubs, setRemoteSearchClubs] = useState<readonly CatalogClubSummary[] | null>(
    null,
  );
  const [selectedClub, setSelectedClub] = useState<CatalogClubSummary | null>(null);
  const [loadingClubs, setLoadingClubs] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [trap, setTrap] = useState("");
  const mountedAtRef = useRef<number>(Date.now());
  const clubsByCountryRef = useRef<Map<string, readonly CatalogClubSummary[]>>(new Map());

  useEffect(() => {
    if (!open) return;
    mountedAtRef.current = Date.now();
    setTrap("");
    setFormError(null);
    clearMessages();
  }, [open, clearMessages]);

  useEffect(() => {
    if (!open || regions.length > 0) return;
    fetch("/api/catalog/regions")
      .then((r) => r.json())
      .then((data: { regions?: CatalogRegionSummary[] }) => {
        if (data.regions) setRegions(data.regions);
      })
      .catch(() => {});
  }, [open, regions.length]);

  useEffect(() => {
    if (!open) return;
    setRemoteSearchClubs(null);
    const cached = clubsByCountryRef.current.get(clubCountry);
    if (cached) {
      setCountryClubs(cached);
      setLoadingClubs(false);
      return;
    }
    let cancelled = false;
    setLoadingClubs(true);
    const params = new URLSearchParams({ country: clubCountry, limit: "500" });
    fetch(`/api/catalog/clubs?${params.toString()}`)
      .then((r) => r.json())
      .then((data: { clubs?: CatalogClubSummary[] }) => {
        if (cancelled) return;
        const list = data.clubs ?? [];
        clubsByCountryRef.current.set(clubCountry, list);
        setCountryClubs(list);
        setLoadingClubs(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingClubs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, clubCountry]);

  // Fallback debounced server query only if country hit the 500-club cap
  useEffect(() => {
    if (!open) return;
    const trimmed = clubQuery.trim();
    if (!trimmed || countryClubs.length < 500) {
      setRemoteSearchClubs(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ country: clubCountry, q: trimmed, limit: "120" });
      fetch(`/api/catalog/clubs?${params.toString()}`)
        .then((r) => r.json())
        .then((data: { clubs?: CatalogClubSummary[] }) => {
          if (!cancelled) setRemoteSearchClubs(data.clubs ?? []);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, clubCountry, clubQuery, countryClubs.length]);

  const clubs = useMemo(() => {
    const qNorm = normalizeSearchText(clubQuery);
    if (!qNorm) return countryClubs;
    if (remoteSearchClubs) return remoteSearchClubs;
    return countryClubs.filter(
      (c) =>
        normalizeSearchText(c.name).includes(qNorm) ||
        normalizeSearchText(c.slug).includes(qNorm),
    );
  }, [clubQuery, countryClubs, remoteSearchClubs]);

  if (!open) return null;

  const toggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code],
    );
  };

  async function handleStart() {
    if (!selectedClub) return;
    setFormError(null);
    if (trap.trim().length > 0) {
      setFormError("Não foi possível validar sua solicitação. Tente novamente.");
      return;
    }
    const cleanName = trimPlainText(saveName, 80);
    if (!cleanName) {
      setFormError("Informe um nome válido para a carreira.");
      return;
    }
    const cleanManager = trimPlainText(managerName, 60) || "Treinador";
    const ok = await createNewSave({
      name: cleanName,
      managerName: cleanManager,
      gameMode,
      userClubId: selectedClub.id,
      selectedCountryCodes:
        gameMode === "realistic"
          ? regions.map((r) => r.countryCode)
          : [...new Set([...selectedCodes, selectedClub.countryCode])],
      botCheck: {
        trap,
        elapsedMs: Math.min(86_400_000, Math.max(0, Date.now() - mountedAtRef.current)),
      },
    });
    if (ok) {
      onClose();
      router.push("/game");
    }
  }

  const visibleError = formError ?? storeError;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="relative flex items-center justify-between overflow-hidden border-b border-[var(--border-subtle)] px-6 py-5">
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-30"
            style={{ backgroundImage: "url('/assets/backgrounds/trophy-tunnel.jpg')" }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface)]/80 to-transparent" />
          <div className="relative z-10">
            <h2 className="text-xl font-black">Sua próxima conquista começa aqui</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Defina o modo, as ligas e o seu clube.
            </p>
            {visibleError && (
              <p className="mt-1 text-xs font-semibold text-rose-400">{visibleError}</p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="relative z-10">
            <X className="h-5 w-5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <HoneypotField value={trap} onChange={setTrap} name="club_website" />
          {/* Name, Manager & Game Mode */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Nome do Save</label>
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Nome do Treinador</label>
              <input
                type="text"
                placeholder="Ex: Matheus Amorim"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setGameMode("classic")}
              className={`rounded-xl border p-3 text-left transition ${
                gameMode === "classic"
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Shield className="h-4 w-4 text-[var(--accent-primary)]" />
                Modo Padrão (Brasfoot)
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Escolha quais ligas ativar. Economia simples, mercado direto e simulação rápida.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setGameMode("realistic")}
              className={`rounded-xl border p-3 text-left transition ${
                gameMode === "realistic"
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/10"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="h-4 w-4 text-[var(--accent-secondary)]" />
                Modo Realista (Global)
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Todos os 44 países e copas em paralelo, bancos, FFP, transferban e gatilhos.
              </p>
            </button>
          </div>

          {/* Active Leagues */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Globe className="h-4 w-4 text-[var(--accent-secondary)]" />
                {gameMode === "realistic"
                  ? `Mundo Global Ativo (${regions.length || 44} países em paralelo)`
                  : `Ligas Ativas (${selectedCodes.length} selecionadas)`}
              </div>
              {gameMode === "classic" && (
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSelectedCodes([...preset.codes])}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] hover:border-[var(--accent-primary)]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {gameMode === "classic" ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {regions.map((r) => {
                  const active = selectedCodes.includes(r.countryCode);
                  return (
                    <button
                      key={r.countryCode}
                      type="button"
                      onClick={() => toggleCode(r.countryCode)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <CountryFlag code={r.countryCode} name={r.name} size={16} />
                      <span>{r.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                No Modo Realista, todas as regiões, calendários anuais/europeus, copas nacionais,
                estaduais e continentais rodam automaticamente em segundo plano.
              </p>
            )}
          </div>

          {/* Club Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <CustomSelect
                value={clubCountry}
                onChange={setClubCountry}
                searchable
                className="w-56"
                options={[
                  { value: "ALL", label: "Todos os países" },
                  ...regions.map((r) => ({
                    value: r.countryCode,
                    label: `${r.name} (${r.clubCount})`,
                  })),
                ]}
              />
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  placeholder="Buscar clube pelo nome..."
                  value={clubQuery}
                  onChange={(e) => setClubQuery(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>

            {loadingClubs ? (
              <p className="py-6 text-center text-xs text-[var(--text-secondary)]">Carregando clubes...</p>
            ) : (
              <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {clubs.map((club) => {
                  const chosen = selectedClub?.id === club.id;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClub(club)}
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        chosen
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 hover:border-[var(--text-secondary)]"
                      }`}
                    >
                      <ClubBadge
                        assetKey={club.assetKey}
                        name={club.name}
                        primaryColor={club.primaryColor}
                        secondaryColor={club.secondaryColor}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{club.name}</p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          {club.countryName} · OVR {club.avgOverall} · Rep {club.reputation}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
          <div className="text-xs text-[var(--text-secondary)]">
            {visibleError ? (
              <span className="font-semibold text-rose-400">{visibleError}</span>
            ) : selectedClub ? (
              <span>
                Clube escolhido: <strong className="text-[var(--text-primary)]">{selectedClub.name}</strong> ({selectedClub.stadiumName})
              </span>
            ) : (
              "Selecione um clube para começar."
            )}
          </div>
          <button
            type="button"
            disabled={!selectedClub || loading}
            onClick={() => void handleStart()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-40"
          >
            <Play className="h-4 w-4" />
            {loading ? "Gerando mundo..." : "Iniciar Carreira"}
          </button>
        </div>
      </div>
    </div>
  );
}

