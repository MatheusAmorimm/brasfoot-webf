import type { PressInterviewTrigger } from "@/domain/entities/press-interview";
import type { NewsCategory } from "@/domain/types/enums";

export const FALLBACK_PRESS_IMAGE = "/assets/backgrounds/hero-stadium.jpg";

export function getInterviewImageUrl(trigger: PressInterviewTrigger): string {
  switch (trigger) {
    case "presentation":
      return "/assets/press/press-conference.jpg";
    case "post_match_win":
    case "title_race":
      return "/assets/press/match-celebration.jpg";
    case "post_match_draw":
    case "post_match_loss":
      return "/assets/press/touchline-tension.jpg";
    case "youth_spotlight":
      return "/assets/press/youth-training.jpg";
    case "financial_pressure":
      return "/assets/backgrounds/transfer-room.jpg";
  }
}

export function getNewsImageUrl(category: NewsCategory): string {
  switch (category) {
    case "press_interview":
      return "/assets/press/press-conference.jpg";
    case "match_result":
      return "/assets/press/match-celebration.jpg";
    case "crisis":
    case "extreme_weather":
      return "/assets/press/touchline-tension.jpg";
    case "transfer":
    case "transferban":
      return "/assets/backgrounds/transfer-room.jpg";
    case "award":
      return "/assets/backgrounds/trophy-tunnel.jpg";
    case "season_transition":
      return "/assets/backgrounds/hero-stadium.jpg";
  }
}

