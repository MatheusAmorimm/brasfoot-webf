import type {
  CalendarType,
  ClimateZone,
  Confederation,
  Hemisphere,
} from "@/domain/types/enums";

export interface CountryMetadata {
  readonly numericId: number;
  readonly code: string;
  readonly name: string;
  readonly confederation: Confederation;
  readonly calendarType: CalendarType;
  readonly climateZone: ClimateZone;
  readonly hemisphere: Hemisphere;
}

const COUNTRIES: readonly CountryMetadata[] = [
  { numericId: 1, code: "AFS", name: "África do Sul", confederation: "CAF", calendarType: "european", climateZone: "southern_temperate", hemisphere: "south" },
  { numericId: 3, code: "ALE", name: "Alemanha", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 9, code: "ARS", name: "Arábia Saudita", confederation: "AFC", calendarType: "european", climateZone: "arid", hemisphere: "north" },
  { numericId: 11, code: "ARG", name: "Argentina", confederation: "CONMEBOL", calendarType: "annual", climateZone: "southern_temperate", hemisphere: "south" },
  { numericId: 14, code: "AUS", name: "Austrália", confederation: "AFC", calendarType: "european", climateZone: "subtropical", hemisphere: "south" },
  { numericId: 15, code: "AUT", name: "Áustria", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 21, code: "BEL", name: "Bélgica", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
  { numericId: 26, code: "BOL", name: "Bolívia", confederation: "CONMEBOL", calendarType: "annual", climateZone: "subtropical", hemisphere: "south" },
  { numericId: 29, code: "BRA", name: "Brasil", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" },
  { numericId: 42, code: "CHI", name: "Chile", confederation: "CONMEBOL", calendarType: "annual", climateZone: "southern_temperate", hemisphere: "south" },
  { numericId: 43, code: "CHN", name: "China", confederation: "AFC", calendarType: "annual", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 46, code: "COL", name: "Colômbia", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "north" },
  { numericId: 49, code: "COR", name: "Coreia do Sul", confederation: "AFC", calendarType: "annual", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 54, code: "DIN", name: "Dinamarca", confederation: "UEFA", calendarType: "european", climateZone: "nordic", hemisphere: "north" },
  { numericId: 57, code: "EGI", name: "Egito", confederation: "CAF", calendarType: "european", climateZone: "arid", hemisphere: "north" },
  { numericId: 60, code: "EQU", name: "Equador", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" },
  { numericId: 62, code: "ESC", name: "Escócia", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
  { numericId: 65, code: "ESP", name: "Espanha", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 68, code: "EUA", name: "Estados Unidos", confederation: "CONCACAF", calendarType: "annual", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 69, code: "FIJ", name: "Fiji", confederation: "OFC", calendarType: "annual", climateZone: "tropical", hemisphere: "south" },
  { numericId: 70, code: "FIN", name: "Finlândia", confederation: "UEFA", calendarType: "annual", climateZone: "nordic", hemisphere: "north" },
  { numericId: 72, code: "FRA", name: "França", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
  { numericId: 76, code: "GEO", name: "Geórgia", confederation: "UEFA", calendarType: "annual", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 78, code: "GRE", name: "Grécia", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 85, code: "HOL", name: "Holanda", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
  { numericId: 97, code: "ING", name: "Inglaterra", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
  { numericId: 104, code: "ITA", name: "Itália", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 107, code: "JAP", name: "Japão", confederation: "AFC", calendarType: "annual", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 129, code: "MAR", name: "Marrocos", confederation: "CAF", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 131, code: "MEX", name: "México", confederation: "CONCACAF", calendarType: "european", climateZone: "subtropical", hemisphere: "north" },
  { numericId: 142, code: "NOR", name: "Noruega", confederation: "UEFA", calendarType: "annual", climateZone: "nordic", hemisphere: "north" },
  { numericId: 150, code: "PAR", name: "Paraguai", confederation: "CONMEBOL", calendarType: "annual", climateZone: "subtropical", hemisphere: "south" },
  { numericId: 151, code: "PER", name: "Peru", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" },
  { numericId: 152, code: "POL", name: "Polônia", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 154, code: "POR", name: "Portugal", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 159, code: "RTC", name: "República Tcheca", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 162, code: "RUS", name: "Rússia", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 179, code: "SUE", name: "Suécia", confederation: "UEFA", calendarType: "annual", climateZone: "nordic", hemisphere: "north" },
  { numericId: 180, code: "SUI", name: "Suíça", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 192, code: "TUR", name: "Turquia", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
  { numericId: 193, code: "UCR", name: "Ucrânia", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
  { numericId: 195, code: "URU", name: "Uruguai", confederation: "CONMEBOL", calendarType: "annual", climateZone: "southern_temperate", hemisphere: "south" },
  { numericId: 198, code: "VEN", name: "Venezuela", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "north" },
  { numericId: 199, code: "VIE", name: "Vietnã", confederation: "AFC", calendarType: "european", climateZone: "tropical", hemisphere: "north" },
];

export const COUNTRY_BY_NUMERIC_ID = new Map<number, CountryMetadata>(
  COUNTRIES.map((c) => [c.numericId, c]),
);

export const COUNTRY_BY_CODE = new Map<string, CountryMetadata>(
  COUNTRIES.map((c) => [c.code, c]),
);

export const ALL_COUNTRY_METADATA = COUNTRIES;

/**
 * Exact alphabetical Brazilian UF mapping used by Brasfoot .ban field `b` (0..26).
 */
export const BRAZIL_STATE_CODES: readonly string[] = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO",
  "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR",
  "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;

export function getCountryMetadataById(numericId: number): CountryMetadata {
  return (
    COUNTRY_BY_NUMERIC_ID.get(numericId) ?? {
      numericId,
      code: `C${numericId}`,
      name: `País #${numericId}`,
      confederation: "UEFA",
      calendarType: "european",
      climateZone: "temperate_atlantic",
      hemisphere: "north",
    }
  );
}

