import type { GameSave } from "@/domain/entities/save";
import { applyPressInterviewAnswer } from "@/domain/services/press-interview-service";

export function answerPressInterview(
  save: GameSave,
  interviewId: string,
  optionId: string,
):
  | { readonly ok: true; readonly save: GameSave; readonly toast: string }
  | { readonly ok: false; readonly error: string } {
  return applyPressInterviewAnswer(save, interviewId, optionId);
}

