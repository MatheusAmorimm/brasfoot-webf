export function getRefAssetUrl(
  relativePath: string,
  baseUrlOverride?: string,
): string {
  const cleanPath = relativePath.replace(/^\/+/, "");
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : process.env.NEXT_PUBLIC_ASSETS_BASE_URL;
  const trimmedBase = rawBase?.trim().replace(/\/+$/, "");
  if (trimmedBase) {
    const asciiPath = cleanPath.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return `${trimmedBase}/${asciiPath}`;
  }
  return `/assets/ref/${cleanPath}`;
}

