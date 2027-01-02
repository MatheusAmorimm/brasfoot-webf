"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Calendar,
  Cloud,
  Download,
  FlaskConical,
  FolderKanban,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  User,
  X,
} from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import { serializeBackupEnvelope } from "@/presentation/lib/format";
import {
  isEncryptedBackupJson,
  serializeEncryptedSaveBackup,
} from "@/infrastructure/security/encrypted-backup";
import { AccountPrivacyModal } from "@/presentation/components/account-privacy-modal";
import { AppToast } from "@/presentation/components/app-toast";
import { AuthGate } from "@/presentation/components/auth-gate";
import { ChangePasswordModal } from "@/presentation/components/change-password-modal";
import { ClubBadge } from "@/presentation/components/club-badge";
import { SoundtrackBar } from "@/presentation/components/soundtrack-bar";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";

const NewGameWizard = dynamic(
  () =>
    import("@/presentation/components/new-game-wizard").then(
      (mod) => mod.NewGameWizard,
    ),
  { ssr: false },
);
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function SaveHub() {
  const router = useRouter();
  const saves = useGameStore((s) => s.saves);
  const authUser = useGameStore((s) => s.authUser);
  const signOut = useGameStore((s) => s.signOut);
  const syncLocalSavesToCloud = useGameStore((s) => s.syncLocalSavesToCloud);
  const transferOverrides = useGameStore((s) => s.transferOverrides);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const openSave = useGameStore((s) => s.openSave);
  const getSaveForExport = useGameStore((s) => s.getSaveForExport);
  const importSaveBackup = useGameStore((s) => s.importSaveBackup);
  const importEncryptedSaveBackup = useGameStore((s) => s.importEncryptedSaveBackup);
  const deleteSave = useGameStore((s) => s.deleteSave);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [section, setSection] = useState<"careers" | "achievements">("careers");
  const [cryptoModal, setCryptoModal] = useState<
    | { kind: "export"; save: GameSave }
    | { kind: "import"; rawJson: string }
    | null
  >(null);
  const [backupPassword, setBackupPassword] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const downloadBlob = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSave = async (saveId: string) => {
    const full = await getSaveForExport(saveId);
    if (!full) return;
    setBackupPassword("");
    setCryptoModal({ kind: "export", save: full });
  };

  const confirmExport = async (encrypted: boolean) => {
    if (!cryptoModal || cryptoModal.kind !== "export") return;
    const safeName =
      cryptoModal.save.name.toLowerCase().replace(/[^a-z0-9-_]+/g, "-") || "carreira";
    if (encrypted) {
      if (backupPassword.length < 6) return;
      const enc = await serializeEncryptedSaveBackup(cryptoModal.save, backupPassword);
      downloadBlob(enc, `${safeName}.e2e.brasfoot.json`);
    } else {
      downloadBlob(serializeBackupEnvelope(cryptoModal.save), `${safeName}.brasfoot.json`);
    }
    setCryptoModal(null);
    setBackupPassword("");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = "";
    if (isEncryptedBackupJson(text)) {
      setBackupPassword("");
      setCryptoModal({ kind: "import", rawJson: text });
      return;
    }
    await importSaveBackup(text);
  };

  const confirmEncryptedImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cryptoModal || cryptoModal.kind !== "import" || !backupPassword) return;
    const ok = await importEncryptedSaveBackup(cryptoModal.rawJson, backupPassword);
    if (ok) {
      setCryptoModal(null);
      setBackupPassword("");
    }
  };

  const unlockedCount = unlockedAchievements.filter((a) => a.unlockedAt !== null).length;
  const latestSave = saves[0];
  const isAdmin = Boolean(authUser?.isAdmin);
  const showQaLab = isAdmin && process.env.NODE_ENV === "development";

  async function handleOpen(saveId: string) {
    const ok = await openSave(saveId);
    if (ok) router.push("/game");
  }

  return (
    <AuthGate>
      <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:flex">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-black leading-tight">Brasfoot Web</h1>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  Edição 2027
                </p>
              </div>
            </div>

            <nav className="space-y-1.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSection("careers")}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition ${
                  section === "careers"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <FolderKanban className="h-4 w-4" />
                Carreiras ({saves.length})
              </button>
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-4 w-4 text-[var(--accent-primary)]" />
                Nova Carreira
              </button>
              {isAdmin && (
                <>
                  <Link
                    href="/transfer-manager"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <ShieldCheck className="h-4 w-4 text-[var(--accent-secondary)]" />
                    Painel Admin ({transferOverrides.length})
                  </Link>
                  {showQaLab && (
                    <Link
                      href="/qa-lab"
                      className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <FlaskConical className="h-4 w-4 text-[var(--accent-primary)]" />
                      Laboratório QA (10 Telas)
                    </Link>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setSection("achievements")}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition ${
                  section === "achievements"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Award className="h-4 w-4 text-amber-400" />
                Conquistas ({unlockedCount}/{unlockedAchievements.length})
              </button>
            </nav>
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <SoundtrackBar compact />
            <ThemeSwitcher />
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-xs">
              <div className="flex items-center gap-2">
                {authUser ? (
                  <Cloud className="h-4 w-4 text-[var(--accent-primary)]" />
                ) : (
                  <User className="h-4 w-4 text-[var(--text-secondary)]" />
                )}
                <span className="truncate font-semibold">
                  {authUser ? authUser.email : "Modo Visitante"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {authUser && (
                  <>
                    <button
                      type="button"
                      onClick={() => void syncLocalSavesToCloud()}
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold hover:border-[var(--accent-secondary)]"
                    >
                      Sincronizar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPasswordModalOpen(true)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold hover:border-[var(--accent-primary)]"
                    >
                      <KeyRound className="h-3 w-3" />
                      Senha
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrivacyModalOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold hover:border-[var(--accent-secondary)]"
                    >
                      <Shield className="h-3 w-3" />
                      Privacidade
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold hover:border-rose-500/60 hover:text-rose-400"
                >
                  <LogOut className="h-3 w-3" />
                  Sair
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Hub Area */}
        <div className="flex-1 overflow-y-auto">
          {/* Mobile/Tablet compact top bar */}
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 lg:hidden">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[var(--accent-primary)]" />
              <span className="font-black">Brasfoot Web</span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              {authUser && (
                <>
                  <button
                    type="button"
                    onClick={() => setPasswordModalOpen(true)}
                    title="Alterar senha"
                    aria-label="Alterar senha"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 hover:border-[var(--accent-primary)]"
                  >
                    <KeyRound className="h-4 w-4 text-[var(--accent-primary)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrivacyModalOpen(true)}
                    title="Privacidade e LGPD"
                    aria-label="Privacidade e LGPD"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 hover:border-[var(--accent-secondary)]"
                  >
                    <Shield className="h-4 w-4 text-[var(--accent-secondary)]" />
                  </button>
                </>
              )}
              {isAdmin && (
                <>
                  <Link
                    href="/transfer-manager"
                    title="Painel Administrativo"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
                  >
                    <ShieldCheck className="h-4 w-4 text-[var(--accent-secondary)]" />
                  </Link>
                  {showQaLab && (
                    <Link
                      href="/qa-lab"
                      title="Laboratório QA"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
                    >
                      <FlaskConical className="h-4 w-4 text-[var(--accent-primary)]" />
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          <main className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
            {/* Hero Stadium Banner */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-transparent" />
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 p-8 md:p-10">
                <div className="max-w-xl space-y-3">
                  <span className="inline-block rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Temporada 2027 · 44 Ligas
                  </span>
                  <h2 className="text-3xl font-black tracking-tight text-white md:text-4xl">
                    Comande seu clube. Conquiste tudo.
                  </h2>
                  <p className="text-sm text-slate-300">
                    Do estadual à taça mundial. Escolha seu time e faça história.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-bold text-[var(--accent-contrast)] shadow-lg transition hover:opacity-90"
                    >
                      <Plus className="h-4 w-4" />
                      Nova Carreira
                    </button>
                    {latestSave && (
                      <button
                        type="button"
                        onClick={() => void handleOpen(latestSave.id)}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                      >
                        <Play className="h-4 w-4" />
                        Continuar {latestSave.name}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {section === "careers" ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Suas Carreiras ({saves.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void handleImportFile(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
                    >
                      <Upload className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      Importar Backup
                    </button>
                  </div>
                </div>

                {saves.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center">
                    <Trophy className="mx-auto h-10 w-10 text-[var(--accent-primary)]/50" />
                    <p className="mt-3 text-sm font-bold">Nenhuma carreira iniciada</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Clique em &ldquo;Nova Carreira&rdquo; para escolher seu clube (ex.: Juventus-SP no Paulistão A1!).
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {saves.map((s) => (
                      <div
                        key={s.id}
                        className="group flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-lg transition hover:border-[var(--accent-primary)]/60"
                      >
                        <div className="flex items-start gap-3">
                          <ClubBadge
                            assetKey={s.clubAssetKey}
                            name={s.clubName}
                            primaryColor={s.primaryColor}
                            secondaryColor={s.secondaryColor}
                            size={48}
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate font-bold">{s.name}</h4>
                            <p className="truncate text-xs text-[var(--text-secondary)]">
                              {s.clubName}
                            </p>
                            <p className="truncate text-[11px] font-medium text-[var(--accent-secondary)]">
                              {s.natLeagueName
                                ? `${s.natLeagueName}${s.stateLeagueName ? ` · ${s.stateLeagueName}` : ""}`
                                : `Sem Divisão · ${s.stateLeagueName ?? "Estadual"}`}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                              <span
                                className={`rounded-full px-2 py-0.5 font-bold ${
                                  s.gameMode === "realistic"
                                    ? "bg-sky-500/20 text-sky-300"
                                    : "bg-emerald-500/20 text-emerald-300"
                                }`}
                              >
                                {s.gameMode === "realistic" ? "Realista" : "Padrão"}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                                <Calendar className="h-3 w-3" />
                                {formatDatePtBr(s.currentDate)}
                              </span>
                              <span className="font-semibold text-[var(--accent-primary)]">
                                {formatMoney(s.balance)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpen(s.id)}
                            className="flex-1 rounded-xl bg-[var(--accent-primary)] py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:opacity-90"
                          >
                            Continuar Carreira
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportSave(s.id)}
                            aria-label={`Exportar backup de ${s.name}`}
                            title="Exportar backup"
                            className="rounded-xl border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] transition hover:border-[var(--accent-secondary)] hover:text-[var(--accent-secondary)]"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteSave(s.id)}
                            aria-label={`Excluir ${s.name}`}
                            className="rounded-xl border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] transition hover:border-rose-500/60 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Conquistas Globais ({unlockedCount}/{unlockedAchievements.length})
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {unlockedAchievements.map((a) => (
                    <div
                      key={a.key}
                      className={`rounded-2xl border p-4 text-xs ${
                        a.unlockedAt
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-70"
                      }`}
                    >
                      <p className="font-bold">{a.title}</p>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{a.description}</p>
                      {a.unlockedAt && (
                        <p className="mt-2 text-[10px] font-semibold text-emerald-400">
                          Desbloqueada em {formatDatePtBr(a.unlockedAt)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>
        </div>

        {cryptoModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-base font-bold">
                  <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
                  {cryptoModal.kind === "export"
                    ? "Exportar Backup Seguro"
                    : "Descriptografar Backup"}
                </h2>
                <button
                  type="button"
                  onClick={() => setCryptoModal(null)}
                  aria-label="Fechar"
                >
                  <X className="h-4 w-4 text-[var(--text-secondary)]" />
                </button>
              </div>

              {cryptoModal.kind === "export" ? (
                <div className="space-y-3 text-xs">
                  <p className="text-[var(--text-secondary)]">
                    Defina uma senha (mín. 6 caracteres) para criptografar seu backup ponta a ponta (AES-256-GCM).
                  </p>
                  <input
                    type="password"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder="Senha de proteção do backup"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm focus:border-[var(--accent-primary)]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={backupPassword.length < 6}
                      onClick={() => void confirmExport(true)}
                      className="flex-1 rounded-xl bg-[var(--accent-primary)] py-2 font-bold text-[var(--accent-contrast)] disabled:opacity-40"
                    >
                      Exportar Criptografado
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmExport(false)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold"
                    >
                      Padrão
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void confirmEncryptedImport(e)} className="space-y-3 text-xs">
                  <p className="text-[var(--text-secondary)]">
                    Este arquivo está protegido por criptografia. Digite a senha para restaurar sua carreira.
                  </p>
                  <input
                    type="password"
                    required
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder="Senha do backup"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[var(--accent-primary)] py-2 font-bold text-[var(--accent-contrast)]"
                  >
                    Restaurar Carreira
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        <NewGameWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
        <AppToast />
        <ChangePasswordModal
          open={passwordModalOpen}
          onClose={() => setPasswordModalOpen(false)}
        />
        <AccountPrivacyModal
          open={privacyModalOpen}
          onClose={() => setPrivacyModalOpen(false)}
        />
      </div>
    </AuthGate>
  );
}
