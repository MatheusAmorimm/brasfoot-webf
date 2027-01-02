import type { GameTab } from "@/presentation/stores/game-store";

export type TutorialEventId =
  | "first_tab_squad"
  | "first_tab_finances"
  | "first_tab_market"
  | "first_tab_youth"
  | "first_tab_inbox"
  | "first_press_interview"
  | "first_live_match"
  | "first_var_event"
  | "first_penalty_event"
  | "first_stadium_construction";

export interface OnboardingTourStep {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly bullets: readonly string[];
  readonly targetTab?: GameTab;
}

export interface ContextualTutorialTip {
  readonly id: TutorialEventId;
  readonly title: string;
  readonly badge: string;
  readonly bullets: readonly string[];
}

export const ONBOARDING_TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    id: "welcome-hub",
    title: "Central do Técnico",
    subtitle: "Passo 1 de 7 · Mesa Gerencial",
    description:
      "Aqui é o seu painel de comando diário. Entrevistas de imprensa e tarefas urgentes aparecem sempre em primeiro lugar.",
    bullets: [
      "Responda coletivas na hora — cada fala mexe com torcida, diretoria e moral.",
      "Acompanhe pendências críticas: titulares lesionados, e-mails e contratos vencendo.",
      "Use o botão Avançar / Jogar na barra lateral quando estiver pronto para a rodada.",
    ],
    targetTab: "overview",
  },
  {
    id: "squad-tactics",
    title: "Elenco & Tática Livre",
    subtitle: "Passo 2 de 7 · 3 Camadas & Zonas",
    description:
      "Monte a escalação do seu jeito, movendo jogadores entre Titulares, Banco e Não Relacionados.",
    bullets: [
      "Clique ou arraste qualquer jogador de linha para as zonas livres do gramado.",
      "Sua formação personalizada é mantida intacta quando a partida começa.",
      "Defina capitão, batedor de falta e escanteio diretamente na tela tática.",
    ],
    targetTab: "squad",
  },
  {
    id: "calendar-cups",
    title: "Calendário, Estaduais & Copas",
    subtitle: "Passo 3 de 7 · Temporada Real",
    description:
      "Os 27 campeonatos estaduais seguem seus regulamentos oficiais de 2026, junto às divisões nacionais e copas.",
    bullets: [
      "Consulte datas de jogos, fases de grupos e mata-matas no Calendário.",
      "Fique atento à sequência de jogos para gerenciar o fôlego do elenco.",
    ],
    targetTab: "calendar",
  },
  {
    id: "live-match",
    title: "Partida ao Vivo",
    subtitle: "Passo 4 de 7 · Controle Total",
    description:
      "Durante o jogo, acompanhe o Lance a Lance fixo entre as escalações, com pausas e substituições no topo.",
    bullets: [
      "Use Pausar e Substituir (X/5) no topo sem precisar rolar a tela.",
      "No Intervalo ou na Prancheta, mude formação e posicione atletas livremente.",
      "VAR e pênaltis pausam o jogo automaticamente para decisões dramáticas.",
    ],
  },
  {
    id: "stadium-finances",
    title: "Estádio, Obras & Finanças",
    subtitle: "Passo 5 de 7 · Gestão Patrimonial",
    description:
      "No modo realista, amplie arquibancadas, construa lojas para ganhar comissão e negocie estádio temporário durante obras.",
    bullets: [
      "Compare 3 empreiteiras diferentes (custo vs. prazo de entrega).",
      "Lojas, praça de alimentação e camarotes geram receita extra todo jogo em casa.",
      "Obras grandes interditam a arena: feche acordo com um estádio provisório.",
    ],
    targetTab: "finances",
  },
  {
    id: "market-youth",
    title: "Mercado, Olheiros & Base",
    subtitle: "Passo 6 de 7 · Elenco de Futuro",
    description:
      "Busque reforços com filtros de vontade do jogador, negocie luvas/salários e desenvolva joias da base.",
    bullets: [
      "Use Olheiros para revelar atributos exatos antes de pagar caro.",
      "A base evolui todo mês: invista nos talentos de maior potencial.",
    ],
    targetTab: "market",
  },
  {
    id: "inbox-press",
    title: "Caixa de Entrada & Imprensa",
    subtitle: "Passo 7 de 7 · Comunicação",
    description:
      "Propostas de patrocínio, ofertas de eventos no estádio e comunicados de obras chegam no seu e-mail.",
    bullets: [
      "Aceite ou recuse propostas antes do prazo expirar.",
      "Você pode reabrir este guia quando quiser pelo botão Tutorial na barra lateral.",
    ],
    targetTab: "inbox",
  },
];

export const CONTEXTUAL_TUTORIAL_TIPS: Readonly<Record<TutorialEventId, ContextualTutorialTip>> = {
  first_tab_squad: {
    id: "first_tab_squad",
    badge: "Primeira vez · Tática",
    title: "Como montar sua escalação personalizada",
    bullets: [
      "Arraste ou clique em um titular e depois em qualquer zona livre do campo.",
      "Movimente jogadores entre Titulares, Banco (12 vagas) e Não Relacionados.",
      "Sua formação personalizada é salva automaticamente e vai para o jogo!",
    ],
  },
  first_tab_finances: {
    id: "first_tab_finances",
    badge: "Primeira vez · Estádio & Finanças",
    title: "Orçamento, Empreiteiras e Lojas",
    bullets: [
      "Escolha arquibancadas, lojas (comissão por torcedor), camarotes, gramado e materiais.",
      "Compare as 3 empreiteiras entre custo mais baixo e prazo mais rápido.",
      "Obras que interditam o estádio permitem alugar outro campo na região.",
    ],
  },
  first_tab_market: {
    id: "first_tab_market",
    badge: "Primeira vez · Mercado",
    title: "Negociações realistas de atletas",
    bullets: [
      "Filtre por interesse do jogador e status (à venda ou empréstimo).",
      "Negocie taxa de transferência, salário mensal e luvas com o atleta.",
    ],
  },
  first_tab_youth: {
    id: "first_tab_youth",
    badge: "Primeira vez · Base",
    title: "Categorias de Base Dinâmicas",
    bullets: [
      "Seus jovens evoluem ou estagnam mês a mês conforme o investimento.",
      "Promova talentos ao profissional ou dispense quem não vai vingar.",
    ],
  },
  first_tab_inbox: {
    id: "first_tab_inbox",
    badge: "Primeira vez · E-mails",
    title: "Propostas e Avisos Oficiais",
    bullets: [
      "Patrocínios, convites de eventos e conclusão de obras chegam aqui.",
      "E-mails com propostas pedem decisão: Aceitar ou Recusar.",
    ],
  },
  first_press_interview: {
    id: "first_press_interview",
    badge: "Primeira vez · Imprensa",
    title: "Sua primeira coletiva!",
    bullets: [
      "Cada resposta afeta a confiança da Torcida, Diretoria e Moral do elenco.",
      "O resultado oficial (incluindo pênaltis) define a pauta da entrevista.",
    ],
  },
  first_live_match: {
    id: "first_live_match",
    badge: "Primeira vez · Jogo ao Vivo",
    title: "Comande da beira do campo",
    bullets: [
      "Os botões Pausar e Substituir (X/5) ficam no topo para acesso rápido.",
      "O feed Lance a Lance rola automaticamente — role para cima para rever jogadas antigas.",
    ],
  },
  first_var_event: {
    id: "first_var_event",
    badge: "Primeira vez · VAR",
    title: "Árbitro de Vídeo acionado!",
    bullets: [
      "O jogo pausa automaticamente enquanto o monitor revisa o lance.",
      "O VAR pode anular gols, confirmar faltas graves ou marcar pênaltis.",
    ],
  },
  first_penalty_event: {
    id: "first_penalty_event",
    badge: "Primeira vez · Pênalti",
    title: "Decida na marca da cal!",
    bullets: [
      "A favor: escolha o batedor e o canto do gol.",
      "Contra: escolha para onde seu goleiro vai pular para defender.",
    ],
  },
  first_stadium_construction: {
    id: "first_stadium_construction",
    badge: "Primeira vez · Obras",
    title: "Seu estádio está em reforma!",
    bullets: [
      "Acompanhe o progresso e os dias restantes na aba Finanças & Estádio.",
      "Se houver interdição, escolha um estádio temporário para minimizar prejuízos.",
    ],
  },
};

export interface TutorialStorageState {
  readonly onboardingCompleted: boolean;
  readonly tipsEnabled: boolean;
  readonly seenEvents: Readonly<Record<string, boolean>>;
}

const STORAGE_KEY = "brasfoot-web:tutorial-state:v1";

const DEFAULT_STATE: TutorialStorageState = {
  onboardingCompleted: false,
  tipsEnabled: true,
  seenEvents: {},
};

export function loadTutorialState(): TutorialStorageState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<TutorialStorageState>;
    return {
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
      tipsEnabled: parsed.tipsEnabled !== false,
      seenEvents:
        parsed.seenEvents && typeof parsed.seenEvents === "object"
          ? parsed.seenEvents
          : {},
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveTutorialState(state: TutorialStorageState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function emitTutorialEvent(eventId: TutorialEventId): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<TutorialEventId>("brasfoot:tutorial-event", {
      detail: eventId,
    }),
  );
}

