/**
 * Pure domain check for administrator privileges.
 * Relies exclusively on server-controlled app_metadata or persisted profile role
 * (never user-editable metadata).
 */
export function isAdminFromMetadata(
  appMetadata?: Record<string, unknown> | null,
  profileRole?: string | null,
): boolean {
  if (profileRole === "admin") return true;
  if (!appMetadata) return false;
  if (appMetadata.role === "admin") return true;
  if (appMetadata.is_admin === true) return true;
  return false;
}

