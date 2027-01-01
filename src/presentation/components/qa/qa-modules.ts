import type { QaModuleSlug } from "@/application/dtos/qa-lab.dto";

export interface QaModuleMeta {
  readonly slug: QaModuleSlug;
  readonly title: string;
  readonly shortTitle: string;
  readonly category: string;
  readonly description: string;
  readonly highlights: readonly string[];
}

export const QA_MODULES: readonly QaModuleMeta[] = [
  {
    slug: "penalties",
    title: "Pênaltis Interativos & Disputas",
    shortTitle: "Pênaltis & Animações",
    category: "Partida",
    description:
      "Teste o modal real de pênalti a favor/contra, animações em todos os cantos, trave, defesa e disputa mata-mata.",
    highlights: ["Modal A Favor / Contra", "Mesmo canto = defesa", "Trave & Por cima", "Disputa Mata-Mata"],
  },
  {
    slug: "var-match",
    title: "VAR Dramático & Motor de Partida",
    shortTitle: "VAR & Simulação",
    category: "Partida",
    description:
      "Acione a cerimônia completa do VAR (gol anulado, pênalti, confirmação, falta grave) e simule partidas sob medida.",
    highlights: ["Overlay VAR completo", "Encadear VAR → Pênalti", "xG, posse e eventos", "Táticas & clima"],
  },
  {
    slug: "audio",
    title: "Áudio, Apitos & Som Ambiente",
    shortTitle: "Áudio & Apitos",
    category: "Experiência",
    description:
      "Teste os 14 efeitos sonoros, loops de torcida e chuva, recorte de apitos e proteção anti-sobreposição.",
    highlights: ["14 SFX da partida", "Torcida & Chuva", "Apito 1º / 2º / 5º", "Anti-sobreposição"],
  },
  {
    slug: "climate",
    title: "Clima Regional & Modificadores",
    shortTitle: "Clima & Estações",
    category: "Simulação",
    description:
      "Audite 100 a 500 amostras em todas as 8 zonas climáticas e valide 0% neve em regiões tropicais.",
    highlights: ["8 zonas climáticas", "Distribuição real", "0% neve no Brasil", "Modificadores de jogo"],
  },
  {
    slug: "tactics",
    title: "Escalação Livre, Overall & Treino",
    shortTitle: "Elenco & Táticas",
    category: "Gestão",
    description:
      "Interaja com o campo livre (27 zonas), camisas reais, cálculo de Overall FIFA, química e aposentadoria com base.",
    highlights: ["Campo livre 27 zonas", "Camisa real", "Overall & química", "Aposentar & promover"],
  },
  {
    slug: "economy",
    title: "Economia, Crédito, FFP & Adversidades",
    shortTitle: "Economia & FFP",
    category: "Adversidades",
    description:
      "Simule inadimplência de 1 a 4 meses (Transferban, multa e perda de pontos) e compare evolução orgânica de clubes.",
    highlights: ["Transferban 180d", "Dedução FFP (-3 pts)", "Score bancário", "Patrocínio & eventos"],
  },
  {
    slug: "transfers",
    title: "Mercado, Empréstimos & Gatilhos",
    shortTitle: "Transferências",
    category: "Mercado",
    description:
      "Teste negociação realista (luvas, salário, parcelas, papel no elenco), Transferban e gatilho obrigatório de compra.",
    highlights: ["Contrapropostas", "Bloqueio Transferban", "Gatilho obrigatório", "Olheiro & revenda"],
  },
  {
    slug: "calendar-season",
    title: "Calendário 2027 & Virada de Temporada",
    shortTitle: "Calendário & Épocas",
    category: "Integridade",
    description:
      "Audite janelas oficiais 2027 (zero conflito Estadual × Série A), amistoso 48h e rode até 3 temporadas com Sanity Check.",
    highlights: ["CBF 2027 + Europa", "Descanso ≥ 2 dias", "Conflito amistoso 48h", "Sanity Check"],
  },
  {
    slug: "awards-board",
    title: "Premiações, Rankings & Diretoria",
    shortTitle: "Prêmios & Diretoria",
    category: "Carreira",
    description:
      "Gere Bola de Ouro, TOTW, POTM, TOTS, Puskás, Ranking de Técnicos/Clubes, avaliação da diretoria e torneio de seleções.",
    highlights: ["Prêmios globais", "Ranking Brasfoot", "Confiança diretoria", "Seleções & inbox"],
  },
  {
    slug: "security",
    title: "Segurança, SQLi, Honeypot & Cripto E2E",
    shortTitle: "Segurança & E2E",
    category: "Segurança",
    description:
      "Valide política de senha, filtros anti-SQLi/XSS, honeypot, criptografia AES-256-GCM de backup e conquistas.",
    highlights: ["Política de senha", "Payloads SQLi/XSS", "Honeypot bot trap", "Backup AES-256-GCM"],
  },
];

export function getQaModuleBySlug(slug: string): QaModuleMeta | undefined {
  return QA_MODULES.find((m) => m.slug === slug);
}

