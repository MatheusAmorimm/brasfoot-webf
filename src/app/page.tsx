export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-6 px-6 py-12">
      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-lg">
        <span className="inline-block rounded-full bg-[var(--accent-primary)]/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
          Fase 1 — Fundação &amp; Motor de Domínio
        </span>
        <h1 className="text-4xl font-bold tracking-tight">Brasfoot Web</h1>
        <p className="max-w-2xl text-base text-[var(--text-secondary)]">
          Gerenciador de futebol leve para navegador, com Modo Padrão (clássico
          Brasfoot) e Modo Realista (bancos, Fair Play Financeiro, patrocínios,
          olheiros, gatilhos automáticos de empréstimo e 44 ligas em paralelo).
        </p>

        <div className="grid gap-3 pt-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            <h2 className="text-sm font-semibold">Arquitetura Limpa</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Domínio puro, casos de uso desacoplados e testes headless de 10
              temporadas.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            <h2 className="text-sm font-semibold">Base Atualizada</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Importador binário deduplicado priorizando _referencias-2 + tela
              gerencial de transferências.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
            <h2 className="text-sm font-semibold">Nuvem &amp; Visitante</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Schema Supabase com RLS estrita + modo visitante local validado
              por Zod.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

