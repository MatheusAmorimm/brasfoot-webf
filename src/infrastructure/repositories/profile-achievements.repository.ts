import type { SupabaseClient } from "@supabase/supabase-js";

const ACHIEVEMENTS_KEY = "brasfoot-web:achievements:v1";
const memoryMap = new Map<string, string>();

export function loadLocalAchievements(): ReadonlyMap<string, string> {
  try {
    const raw =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage.getItem(ACHIEVEMENTS_KEY)
        : (memoryMap.get(ACHIEVEMENTS_KEY) ?? null);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, string>;
    return new Map(Object.entries(parsed));
  } catch {
    return new Map();
  }
}

export function saveLocalAchievements(map: ReadonlyMap<string, string>): void {
  const serialized = JSON.stringify(Object.fromEntries(map.entries()));
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(ACHIEVEMENTS_KEY, serialized);
    return;
  }
  memoryMap.set(ACHIEVEMENTS_KEY, serialized);
}

export async function loadCloudAchievements(
  client: SupabaseClient,
): Promise<ReadonlyMap<string, string>> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) return loadLocalAchievements();

  const { data } = await client
    .from("profiles")
    .select("unlocked_achievements")
    .eq("id", userData.user.id)
    .maybeSingle();

  const list = data?.unlocked_achievements;
  if (!Array.isArray(list)) return loadLocalAchievements();
  const map = new Map<string, string>();
  for (const item of list) {
    if (
      item &&
      typeof item === "object" &&
      "key" in item &&
      typeof item.key === "string" &&
      "unlockedAt" in item &&
      typeof item.unlockedAt === "string"
    ) {
      map.set(item.key, item.unlockedAt);
    }
  }
  return map;
}

export async function saveCloudAchievements(
  client: SupabaseClient,
  map: ReadonlyMap<string, string>,
): Promise<void> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) return;
  const payload = [...map.entries()].map(([key, unlockedAt]) => ({ key, unlockedAt }));
  await client.from("profiles").upsert(
    {
      id: userData.user.id,
      unlocked_achievements: payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
}

