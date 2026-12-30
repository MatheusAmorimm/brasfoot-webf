# AGENTS.md — Diretrizes Globais para Agentes de Código

Este documento define as regras obrigatórias que **todos os agentes de código** devem seguir ao planejar, criar, refatorar ou testar qualquer arquivo neste repositório. Leia sempre o `SPEC.md` antes de iniciar uma tarefa.

---

## 1. Stack Tecnológica e Ambiente
- **Framework:** Next.js (App Router) + TypeScript (`strict: true`).
- **UI & Gráficos:** Tailwind CSS, Recharts (gráficos de evolução), HTML5 Canvas 2D / PixiJS (simulação visual da partida).
- **Estado no Cliente:** Zustand (estado reativo da rodada) + Web Workers quando necessário para não bloquear a UI em simulações pesadas.
- **Banco de Dados:** Supabase (PostgreSQL) com migrations SQL versionadas em `supabase/migrations/`.
- **Testes:** Vitest para regras de domínio e testes *headless*.

---

## 2. Arquitetura Obrigatória (Clean Architecture + SOLID)
Respeite estritamente a separação de camadas e a direção de dependências (de fora para dentro):

- `src/domain/`:
  - Contém Entidades, Value Objects, Enums, regras de negócio puras (Overall estilo FIFA, química, clima regional, simulação de partida, premiações, transição de temporada) e interfaces de repositórios.
  - **Regra:** Zero importações de React, Next.js, Zustand, Supabase ou bibliotecas de I/O.
- `src/application/`:
  - Contém Casos de Uso (`SimulateMatchdayUseCase`, `AdvanceSeasonUseCase`, `CalculateAwardsUseCase`, `NegotiateTransferUseCase`, etc.) e DTOs.
  - **Regra:** Orquestra entidades e interfaces de repositório via injeção de dependência (DIP).
- `src/infrastructure/`:
  - Implementações concretas de repositórios (Supabase Client), parsers de importação/deduplicação das pastas `/_referencia` e `/_referencias-2`, e adaptadores externos.
- `src/presentation/`:
  - Componentes React, páginas Next.js, hooks, Canvas da partida e stores do Zustand.
  - **Regra:** Nenhuma regra de negócio complexa dentro de componentes React. Componentes apenas disparam casos de uso e exibem o estado.

---

## 3. Clean Code & Convenções de TypeScript
- **Tipagem Estrita:** Nunca use `any`. Prefira tipos explícitos, *discriminated unions* e `zod` para validar dados externos (API, Supabase, imports).
- **Responsabilidade Única (SRP):** Funções e classes pequenas e coesas. Se um arquivo passar de ~250–300 linhas, avalie dividir em módulos menores.
- **Imutabilidade no Domínio:** Cálculos de simulação, clima e evolução devem evitar efeitos colaterais ocultos para facilitar testes determinísticos.
- **Nomenclatura:**
  - Código, variáveis, tabelas SQL, classes e métodos em **inglês** (`Club`, `Player`, `AdvanceSeasonUseCase`).
  - Textos de interface (UI), manchetes da imprensa, nomes de posições na tela e mensagens ao usuário em **português (PT-BR)**.
  - Arquivos em `kebab-case` (ex: `advance-season.use-case.ts`, `overall-calculator.ts`).
- **Comentários:** Comente apenas o *porquê* de decisões não óbvias (ex: fórmulas de ponderação ou regras de calendário), nunca o que o código já diz claramente.

---

## 4. Regras de Ouro do Domínio e Dados
1. **Fontes de Referência (`/_referencia` e `/_referencias-2`):**
   - Use essas pastas apenas para mapear estrutura, times, ligas e competições.
   - Nunca copie código legado em Java e nunca altere ou commite arquivos binários/executáveis dessas pastas.
   - O parser deve **normalizar e deduplicar** clubes e competições, atribuindo sempre novos **UUIDs**.
2. **Estabilidade na Passagem de Temporada:**
   - Nunca use índices de array ou IDs sequenciais externos como chave primária ou referência cruzada.
   - Toda virada de temporada (por região) deve passar por um **Sanity Check** antes de persistir: número exato e par de clubes por divisão, ausência de clubes duplicados em duas divisões nacionais e limpeza de registros órfãos.
   - Respeite o calendário regional real (`annual` vs `european`).
3. **Visibilidade & Performance:**
   - Na tela principal, carregue e renderize apenas os dados da **temporada do jogador**.
   - Dados de outras ligas (aba "Outras Ligas") devem usar *lazy loading* / busca sob demanda.
4. **Clima & Gráficos:**
   - A lógica climática deve respeitar o perfil real da região e estação (nunca gerar neve em regiões tropicais).
   - Os efeitos de chuva, neve, vento e calor devem ficar centralizados no domínio da simulação, enquanto texturas, sombras projetadas e partículas ficam isoladas na camada `src/presentation/` (Canvas).
5. **Supabase:**
   - Sempre gere migrations SQL em `supabase/migrations/` quando alterar schema.
   - Use UUID como PK e mantenha índices nas chaves estrangeiras mais consultadas (`save_id`, `league_id`, `club_id`, `season_id`).

---

## 5. Fluxo de Trabalho para Agentes
1. **Antes de codar:** Verifique o `SPEC.md` e o código existente para não duplicar utilitários ou quebrar contratos de interface.
2. **Mudanças incrementais:** Altere apenas o escopo solicitado. Não refatore arquivos não relacionados sem justificativa.
3. **Validação obrigatória:**
   - Sempre rode `tsc --noEmit` (ou build/lint) após mudanças em TypeScript.
   - Sempre crie ou atualize testes em Vitest ao mexer em regras de `src/domain/` ou `src/application/`.
   - Alterações na transição de temporada, economia realista (empréstimos, *transferban*, gatilhos), premiações ou calendário devem manter o teste *headless* de **10 temporadas consecutivas** passando.
4. **Se houver dúvida ou ambiguidade:** Priorize simplicidade, estabilidade e compatibilidade com a Clean Architecture antes de criar abstrações desnecessárias.