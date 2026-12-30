# SPEC.md — Especificação do Jogo de Gerenciamento de Futebol

## 1. Visão Geral e Stack Tecnológica
Jogo de gerenciamento de futebol para navegador focado em **leveza, simulação rápida e estabilidade na passagem de temporada**, inspirado na dinâmica clássica do Brasfoot, mas com gestão moderna, calendário fiel à vida real, premiações e motor gráfico 2D/2.5D leve com clima dinâmico.

- **Referência de Dados:**
  - `/_referencia/_referencias-2`: **fonte prioritária** (base expandida e mais atualizada de times, elencos, competições e ligas).
  - `/_referencia`: fonte complementar (estrutura base original do Brasfoot usada para preencher eventuais clubes/ligas ausentes).
  - *Regra de importação:* Ambas as pastas servem apenas para mapeamento de estrutura, consolidação de dados e sincronização local de assets (`escudos/`, `camisas/`, `trofeus/`, `sons/`) via script, sem uso de código legado Java e sem commitar arquivos binários de referência no Git. O parser deve priorizar `_referencias-2`, mesclar e deduplicar clubes/competições por nome e país normalizados, gerando IDs UUIDv5 determinísticos.
- **Tela Gerencial de Transferências & Atualização de Base (Restrita a Administradores):**
  - Interface dedicada para contas **administradoras** registrarem manualmente novas transferências reais, dispensas/agentes livres, ajustes de elenco e contratos, mantendo o jogo atualizado mesmo após novas janelas do futebol real.
  - O botão de acesso à atualização da base e a rota `/transfer-manager` ficam ocultos/bloqueados para jogadores comuns e visitantes.
  - As alterações manuais ficam persistidas como *overrides* (`catalog_transfer_overrides`, com escrita restrita a admins e leitura liberada para jogadores autenticados) e são aplicadas sobre o catálogo importado ao criar novos saves.
- **Frontend / Fullstack Web:** Next.js (App Router) + TypeScript (strict mode) + Tailwind CSS + Recharts (gráficos de evolução). Foco inicial em **navegador desktop** (PWA e layout mobile aprimorados em fase posterior).
- **Temas Visuais:** Suporte a múltiplos temas selecionáveis (Dark Moderno, Clássico Brasfoot e Light Limpo) via tokens CSS.
- **Camada Gráfica da Partida:** HTML5 Canvas 2D leve com texturas procedurais, sombras projetadas e sistema de partículas climáticas integrado/alternável à tela de partida clássica.
- **Estado & Simulação no Cliente:** Zustand + Web Workers (opcional, para não travar a UI na virada de temporada).
- **Banco de Dados & Persistência:** **Supabase (PostgreSQL)** com RLS estrita para saves na nuvem, autenticação opcional (com **Modo Visitante / Guest** local seguro), histórico de conquistas e banco de dados de elencos/ligas compartilháveis.
- **Arquitetura:** **Clean Architecture**, **Clean Code** e princípios **SOLID**:
  - `src/domain/`: Entidades, Value Objects, regras de negócio puras (cálculo de Overall, química, simulação de partida com física climática, calendário regional, premiações e transição de temporada) e interfaces de repositórios. Zero dependência de frameworks ou Supabase.
  - `src/application/`: Casos de uso (ex: `SimulateMatchdayUseCase`, `AdvanceSeasonUseCase`, `CalculateAwardsUseCase`, `NegotiateTransferUseCase`, `ScheduleStadiumEventUseCase`).
  - `src/infrastructure/`: Implementações concretas (Supabase Client, parsers de importação/deduplicação de `/_referencia` e `/_referencias-2` para JSON/DB).
  - `src/presentation/`: Componentes React, Canvas de partida, páginas Next.js, hooks e stores (Zustand).

---

## 2. Modos de Jogo
O usuário escolhe o modo ao criar um novo save (configuração travada para aquele save):

### 2.1. Modo Padrão (Clássico Brasfoot)
- O jogador **escolhe quais países/ligas ativar** ao criar o save (deixando o jogo ainda mais leve e rápido).
- Economia simplificada (saldo único, bilheteria e premiação).
- Mercado de transferências direto (pagou o valor, levou o jogador).
- Contratos simples com renovação em 1 clique.
- Foco total em velocidade de simulação e disputa rápida de temporadas.

### 2.2. Modo Realista (Gestão Profunda)
- **Mundo Global Ativo:** Todos os 44 países/ligas e todas as copas rodam juntos em segundo plano (estilo FIFA), respeitando o calendário real de cada região.
- **Sistema Bancário & Dívidas:** Empréstimos com bancos (prazos, taxas de juros e parcelas mensais) para cobrir fluxo de caixa ou contratar jogadores.
- **Fair Play Financeiro & Punições:**
  - *Transferban:* Bloqueio de registro de novos jogadores por X janelas caso o clube atrase parcelas de transferências, salários ou empréstimos bancários.
  - *Multas:* Penalidades financeiras e risco de perda de pontos em caso de insolvência.
- **Patrocínios & Receitas Comerciais:**
  - Negociação separada de **Patrocinador Master** e secundários (manga, costas, calção), com metas de desempenho e bônus.
  - **Naming Rights do Estádio:** Contratos de longo prazo com valor fixo anual + bônus por jogos grandes.
  - **Eventos no Estádio:** Shows, festivais e eventos corporativos em datas sem jogo (gera caixa extra, mas pode degradar o gramado e aumentar risco de lesões na partida seguinte).
- **Rede de Olheiros (Scouting):**
  - Envio de olheiros para regiões, países ou ligas específicas.
  - Atributos de jogadores desconhecidos aparecem como faixa (ex: `72–79`) até o relatório completo.
- **Mercado Avançado & Cláusula de Vida Real / Empréstimo com Gatilho:**
  - Compra (à vista, parcelamento, bônus por metas, % de revenda futura).
  - Empréstimo (divisão de salário, taxa de empréstimo, opção de compra ou **obrigação de compra com gatilho automático** — ex: *se jogar 20 partidas ou marcar 10 gols, a compra é ativada automaticamente*).
  - Cláusulas contratuais: bônus por gol/assistência, gatilho de renovação automática por jogos disputados, multa rescisória nacional e internacional distintas.

---

## 3. Calendário Regionalizado & Visibilidade de Ligas

### 3.1. Início de Temporada por Região Real
Cada liga segue o calendário real do seu país/confederação em uma linha do tempo global unificada:
- **Calendário Anual (ex: Brasil, América do Sul, Japão, MLS):** Temporada inicia entre janeiro/fevereiro e encerra em dezembro (com estaduais/pré-temporada e janelas locais).
- **Calendário Europeu (ex: Inglaterra, Espanha, Itália, Alemanha, França, Portugal):** Temporada inicia em julho/agosto e encerra em maio/junho.
- **Todas as Copas desde o início:** Estaduais (ex: `brasil-2026.properties`), Copas Nacionais, Copas Continentais (Libertadores, Sul-Americana, Champions, Europa League, etc.) e estrutura de Seleções Nacionais.
- A simulação avança dia a dia / semana a semana em segundo plano, disparando o início, fim e virada de cada liga exatamente na data real da sua região.

### 3.2. Foco na Própria Liga (Aba "Outras Ligas")
- Na tela principal do save, o jogador **vê apenas a sua própria temporada** (sua tabela, seus próximos jogos, artilharia e copas que disputa), mantendo a interface limpa e a simulação ágil.
- Para acompanhar como estão os outros campeonatos do mundo (classificação, artilheiros, campeões), o jogador acessa uma **aba dedicada "Outras Ligas"** (carregamento sob demanda / *lazy loading*).

---

## 4. Premiações & Destaques (Estilo FIFA / PES)
O sistema calcula e armazena prêmios individuais e coletivos com histórico por temporada:
- **Seleção da Semana (TOTW):** Os 11 melhores jogadores da rodada em cada liga principal (com bônus temporário de moral).
- **Time do Mês & Jogador do Mês (POTM):** Baseado em nota média, gols, assistências e vitórias no mês.
- **Prêmios da Temporada da Liga:** Craque do Campeonato, Artilheiro, Garçom (Líder em Assistências), Luva de Ouro (Goleiro), Revelação (Sub-21) e Time da Temporada (TOTS).
- **Prêmios Globais:** **Bola de Ouro (Ballon d'Or)**, **FIFA The Best**, **Prêmio Puskás** (melhor gol/evento de simulação), **Chuteira de Ouro** e **Melhor Técnico do Ano**.
- Todos os prêmios ficam registrados no perfil/histórico de cada jogador e clube (e geram manchetes na Imprensa).

---

## 5. Melhoria Gráfica & Clima Dinâmico Regional

### 5.1. Visual da Partida & Interface (Fiel ao Brasfoot + Canvas 2D)
- **Layout Principal Fiel ao Brasfoot (Opção B):** Placar em destaque, barra de tempo/progresso, feed de lances e narração ao vivo, cartões/gols/lesões e substituições/ajustes táticos rápidos, com o **campo 2D/2.5D em Canvas integrado/alternável** e múltiplos temas de tela (Dark Moderno, Clássico Brasfoot, Light Limpo).
- **Texturas:** Gramado com faixas de corte, textura de desgaste (influenciada por chuva e eventos no estádio), marcações nítidas e uniformes com cores/padrões do clube (ou camisas/escudos importados de referência).
- **Sombras Projetadas:** Sombras suaves sob jogadores, trave e bola (variando levemente conforme horário do jogo — dia, entardecer ou noite com refletores).
- **Partículas:** Respingos de água/lama em carrinhos na chuva, flocos de neve, poeira ou confete em finais/títulos.

### 5.2. Clima Realista por Região (Com Impacto no Jogo)
Cada país/cidade possui um **perfil climático** compatível com a realidade e a estação do ano:
- *Exemplos:* Inverno europeu e sul do Brasil/Argentina podem ter frio intenso e chuva/neve (neve apenas onde realmente neva na vida real, nunca em locais tropicais); verão no Brasil/Nordeste com calor alto e chuva forte.
- **Impacto Mecânico na Simulação:**
  - **Chuva:** Bola mais rápida/escorregadia no rasteiro, maior chance de chutes de longe e erros de domínio/saída de gol; desgaste físico ligeiramente maior.
  - **Neve:** Visibilidade reduzida, bola mais lenta em gramado acumulado, aumento de erros de passe curto e maior impacto do atributo `FIS`.
  - **Vento Forte:** Desvio/imprecisão em passes longos, cruzamentos e bolas paradas.
  - **Calor Intenso:** Queda mais rápida de fôlego (`FIS`) no segundo tempo, valorizando elenco rotativo e banco de reservas.

---

## 6. Sistema de Jogadores, Química e Evolução

### 6.1. Atributos e Overall (1–99 Estilo FIFA)
- **Atributos Base (1–99):** `RIT`, `FIN`, `PAS`, `DRI`, `DEF`, `FIS`.
- *Goleiros (`GOL`):* Elasticidade, Manejo, Chute, Reflexos, Velocidade, Posicionamento.
- Overall ponderado automaticamente pela posição principal.

### 6.2. Posições Expandidas & Especialidades (PlayStyles)
- **Defesa:** `GOL`, `ZAG`, `LD`, `LE`, `ALA`.
- **Meio-Campo:** `VOL`, `MC`, `MEI`, `MD`, `ME`.
- **Ataque:** `PD`, `PE`, `SA`, `ATA`.
- Até **3 especialidades** por jogador (Finalizador Nato, Chute Colocado, Armador, Motorzinho, Cão de Guarda, Líder/Capitão, Pegador de Pênalti, etc.).

### 6.3. Química, Base Melhorada & Comparador
- **Química / Entrosamento:** Bônus para quem atua na função ideal dentro da tática (ex: `ALA` em 3-5-2, `SA` com `ATA`), penalidade para improvisos e bônus de entrosamento geral (0–100) por tempo juntos/nacionalidade/liderança.
- **Base Melhorada & Regens:** Sub-17 e Sub-20 com investimento anual em estrutura, potencial variável e evolução ligada a minutos em campo.
- **Comparador de Elenco & Gráfico de Evolução (Recharts):** Comparação lado a lado de até 2–3 jogadores e gráfico histórico mensal/anual de Overall e valor de mercado.

---

## 7. Imprensa, Diretoria, Editor & Conquistas
- **Imprensa Dinâmica:** Manchetes curtas pós-rodada, premiações (Bola de Ouro, TOTW), crises, transferban e clima extremo em jogos decisivos.
- **Diretoria Dinâmica:** Objetivos da temporada e barra de **Confiança da Diretoria (0–100)**.
- **Editor de Jogadores:** Criação/edição de nome, idade, nacionalidade, posições, potencial, atributos (Overall em tempo real) e especialidades.
- **Conquistas (Achievements):** Globais no perfil do usuário no Supabase (Tríplice Coroa, Invicto, Davi x Golias, Livre de Dívidas, Joia da Base, Vencer Bola de Ouro com jogador do clube, etc.).

---

## 8. Modelagem Inicial (Supabase / PostgreSQL)
Tabelas principais (todas com `id` UUID):
- `profiles` (usuário e conquistas desbloqueadas)
- `saves` (nome, modo `classic | realistic`, data global no jogo, confiança da diretoria)
- `regions` & `leagues` & `seasons` (calendário `annual | european`, perfil climático, regras de promoção/rebaixamento)
- `clubs` (saldo, dívida, estádio, naming rights, nível da base, reputação, `transferban_until`)
- `players` (club_id, posição principal/secundárias, atributos, overall, potencial, especialidades, contrato, salário, moral)
- `player_history_snapshots` (registro mensal/anual de overall e valor de mercado)
- `contracts_and_clauses` (parcelas, bônus, gatilhos de empréstimo com obrigação de compra)
- `sponsorships` & `loans` & `stadium_events` (economia do Modo Realista)
- `fixtures` & `match_logs` (calendário, clima sorteado da partida, placares, eventos, notas dos jogadores)
- `awards` (Bola de Ouro, The Best, TOTW, POTM, TOTS, artilharia)
- `news_headlines` (imprensa dinâmica)
- `catalog_transfer_overrides` (transferências e ajustes manuais da Tela Gerencial de Atualização de Base)

> **Segurança & Acesso:** Todas as tabelas possuem **Row Level Security (RLS)** habilitada com políticas explícitas `TO authenticated` usando `(select auth.uid()) = user_id` (sem uso de `auth.role()` ou `user_metadata`). O jogo também funciona em **Modo Visitante (Guest)** com persistência local validada por `zod`, permitindo sincronização opcional na nuvem ao fazer login.

---

## 9. Motor de Simulação e Estabilidade (Regra de Ouro)
1. **IDs Únicos (UUID):** Nunca depender de índice de array ou ID sequencial de patch externo.
2. **Sanity Check de Transição de Temporada (por região):** Antes de virar o ano de cada liga, validar número exato e par de clubes por divisão, ausência de clubes duplicados e limpeza segura de aposentados/órfãos.
3. **Transação & Snapshot:** Backup de estado antes de avançar a temporada.
4. **Testes Automatizados (Domain Headless):** Suite em Vitest simulando **10 temporadas seguidas** (com múltiplas regiões e calendários) para validar economia, gatilhos de empréstimo, premiações, clima regional e viradas de ano sem travamentos.

---

## 10. Roadmap em Fases
1. **Fase 1 (Fundação & Domínio):** Setup Next.js + TS strict + Tailwind + Vitest, parser/deduplicador binário (`.ban`, `.cfg`, `.ces`, `.properties`) priorizando `_referencias-2`, migrations SQL Supabase com RLS, núcleo de domínio completo (Overall, química, clima regional, simulação, calendário dual, economia realista, premiações e transição de temporada), casos de uso, adaptadores Guest/Supabase e teste *headless* de 10 temporadas.
2. **Fase 2 (UI Jogável — Modo Padrão + Copa/Partida):** Criação de save (com seleção de ligas no Modo Padrão e 44 países no Modo Realista), temas visuais, elenco, tática, mercado, calendário, aba "Outras Ligas", tela de partida fiel ao Brasfoot + Canvas 2D com clima e Tela Gerencial de Transferências & Atualização de Base.
3. **Fase 3 (UI Completa — Modo Realista):** Bancos/empréstimos, painel de Fair Play Financeiro & *Transferban*, patrocínios, *naming rights*, agenda de eventos no estádio, rede de olheiros com atributos em faixa e negociações com parcelas/gatilhos automáticos.
4. **Fase 4 (Profundidade, Nuvem & Polimento):** Premiações visuais (Bola de Ouro, TOTW, POTM, TOTS), Imprensa, Diretoria, Base/Gráficos Recharts, Editor de Jogadores, Conquistas, Auth + sincronização Supabase, PWA e responsividade mobile.
5. **Fase 5 (Copas Completas, Áudio Clássico & Sala de Troféus):** Mata-mata automático com disputa de pênaltis (`Oitavas → Quartas → Semifinal → Final`), playoffs estaduais, acesso/rebaixamento real entre clubes estaduais sem divisão e a Série D, efeitos sonoros clássicos na partida (`gol`, `intervalo`, `expulsão`, `contusão`, `pênalti`, `fim`), Canvas 2D aprimorado com bandeirinhas e goleiros diferenciados, chaveamento visual e Sala de Troféus do Clube.