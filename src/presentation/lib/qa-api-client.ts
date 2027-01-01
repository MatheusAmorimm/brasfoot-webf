import type { QaScenarioRequest, QaScenarioResponse } from "@/application/dtos/qa-lab.dto";

export async function runQaScenarioApi(
  payload: QaScenarioRequest,
): Promise<QaScenarioResponse> {
  const res = await fetch("/api/qa/scenario", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as QaScenarioResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Não foi possível executar o cenário de QA.");
  }
  return data;
}

