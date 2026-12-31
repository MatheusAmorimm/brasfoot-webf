export interface CatalogRegionSummary {
  readonly id: string;
  readonly countryCode: string;
  readonly name: string;
  readonly confederation: string;
  readonly calendarType: "annual" | "european";
  readonly climateZone: string;
  readonly hemisphere: "north" | "south";
  readonly clubCount: number;
  readonly leagueCount: number;
}

export interface CatalogClubSummary {
  readonly id: string;
  readonly countryCode: string;
  readonly countryName: string;
  readonly name: string;
  readonly slug: string;
  readonly assetKey: string;
  readonly reputation: number;
  readonly stadiumName: string;
  readonly stadiumCapacity: number;
  readonly coachName: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly playerCount: number;
  readonly avgOverall: number;
}

export interface CatalogPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly age: number;
  readonly nationalityCode: string;
  readonly primaryPosition: string;
  readonly overall: number;
  readonly potential: number;
  readonly marketValue: number;
  readonly wage: number;
  readonly clubId: string;
  readonly clubName: string;
  readonly clubCountryCode: string;
  readonly clubAssetKey: string;
}

