"use client";

import { useEffect, type ReactNode } from "react";
import { LoginScreen } from "@/presentation/components/login-screen";
import { useGameStore } from "@/presentation/stores/game-store";

export function AuthGate({ children }: { readonly children: ReactNode }) {
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const authUser = useGameStore((s) => s.authUser);
  const guestAccessGranted = useGameStore((s) => s.guestAccessGranted);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Inicializando Brasfoot Web...
      </div>
    );
  }

  if (!authUser && !guestAccessGranted) {
    return <LoginScreen />;
  }

  return <>{children}</>;
}

