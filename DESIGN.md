# SIGHosp — Design system (mobile)

Fonte única do padrão visual do app. Toda tela nova segue este documento; toda mudança de design atualiza este documento na mesma tarefa.

Tokens: `src/theme.ts` · Layout: `src/layout.ts` · Componentes base: `src/components/`.

## 1. Direção

Soft clinical navy: canvas claro (gelo clínico), cards brancos com borda fina e sombra leve, navy como cor de marca e de ação. Sóbrio, legível, denso o suficiente para uso hospitalar. Texto em pt-BR, frases curtas, sem jargão.

## 2. Tokens

- **Cores**: só `colors.*` de `theme.ts`. Brand `navy #25335d`, `navyDeep #1a2547`, `navySoft`, `navyMist`, `brandGlow #8fa3d4` (brilho em fundo escuro). Canvas `page #f4f6f9`, superfície `white`, bordas `line` / `lineSoft`, fill `fill`.
- **Texto**: `ink` (títulos) · `body` · `muted` (≥4.5:1) · `faint` só decorativo. Em escuro: `onDark` / `onDarkMuted` / `onDarkFaint`.
- **Estado**: `ok`/`okSoft`, `danger`/`dangerSoft`, `warn`/`warnSoft`, `gold`. Texto verde pequeno ou sobre `okSoft` usa `okStrong` (5,4:1); `ok` sobre `okSoft` fica em 3,9:1.
- **Abas setoriais**: `heroAccent` (percentual no herói navy) e `chartSoft` (meses anteriores do histórico), os mesmos valores do PDF.
- **Tipografia**: Source Sans 3 via `font.*` (`regular` … `extrabold`). Números sempre `fontVariant: ['tabular-nums']`.
- **Raios**: `radius.sm 10 · md 14 · lg 18 · xl 24 · pill`.
- **Sombras**: `shadowSoft` (cards), `shadow`, `shadowStrong` (ilhas/CTA flutuante).
- **Movimento**: `motion.fast 160 · base 260 · slow 420`; `motion.native` em todo `useNativeDriver`.

Exceção documentada: cores fixas por meta nos dashboards (`GOAL_COLORS` em `src/api/dashboards.ts`): Meta 1 vermelho, 2 amarelo, 3 azul escuro, 4 azul escuro forte, 5 verde, 6.1 laranja fraco, 6.2 laranja forte.

## 3. Layout

- `useLayout()` + `contentFrame(layout)` em todo conteúdo: gutter 20 (phone) / 28 (tablet), largura máx. 720 / 980.
- Grades com `cellWidth(innerWidth, cols, gap)`; gap padrão 12.
- Tablet = `layout.isTablet` (≥768 e lado menor ≥600): 2 colunas ou lado a lado; gráficos largos ficam em 1 coluna.
- Safe area sempre via `useSafeAreaInsets`.

## 4. Estrutura de tela

Formulários: busca, situação e filtros de setor/ordenação ficam acima da lista. O seletor Todos/Ativos/Inativos usa `SlidingSegment compact`: seleção clara e texto navy; nunca combinar texto navy com o fundo navy da variante padrão. As abas do editor seguem a mesma variante clara. O seletor tem altura mínima 44 e o botão de filtros 48. A primeira carga e as trocas de filtro exibem esqueletos; os filtros continuam utilizáveis. Estados vazios oferecem limpar filtros ou criar um formulário, conforme as permissões. Cartões brancos sem sombra usam raio 14, título ink semibold 18/25 e status discreto com ponto e texto. O setor aparece em 14/20, contagens em 13/18. Sem poço de ícone no cabeçalho. Rodapé com “Editar”/“Ver detalhes” em texto e “Responder” com contorno leve, ambos com alvo 48 e quebra de linha quando necessário. Não repetir botões navy sólidos na listagem.

Editor de formulário: abas Modelo, Perguntas e Regras com rótulos 14/20; seções em 18/24, descrições em 14/20 e enunciados em 16/24 sem truncamento. A pergunta aberta recebe borda navy; perguntas inativas mantêm contraste de texto. Tipos de resposta anunciam a seleção; regras anunciam expansão. Ações de adicionar, remover e reordenar têm alvos de 48. Seletores de setores usam linhas de 56 e texto 16/23. O seletor de formulário mostra nomes completos, estado selecionado acessível e abre sem acionar o teclado automaticamente.

Responder: a visualização das perguntas usa um seletor segmentado com “Uma por vez” e “Todas abertas”, alvos de toque de 48 e estado selecionado acessível. O controle fica acima da lista, separado dos campos de resposta. Cartões recolhíveis têm borda discreta sem sombra, espaçamento de 12, numeração única e enunciado em Source Sans 3 semibold 16/24, preservando o texto cadastrado. Ao expandir, o enunciado aparece completo; ao recolher, mostra até três linhas e o resumo da resposta. O check navy indica preenchimento, enquanto cores de conformidade ficam nas respostas. Erros obrigatórios continuam visíveis no cartão fechado. Alternativas têm intervalo de 8 e texto 15/21.

| Tipo de tela | Header | Exemplo |
|---|---|---|
| Login | Faixa navy compacta com a marca SIGHosp. Formulário branco com o título “Entrar” e largura limitada em telas maiores. Campos com rótulo fixo, foco navy e erro em linha. O conteúdo pode rolar quando o teclado abre. “Esqueci minha senha” fica centralizado abaixo do botão “Entrar”. | `LoginScreen` |
| Atualização obrigatória | Canvas `navyDeep` com `NetworkBackground`. Logo, cartão branco com poço `Download`, título e `PrimaryButton` “Baixar e instalar”. O APK baixa na própria tela, com barra de progresso; em seguida abre o instalador do Android. Sem link, o texto pede o instalador ao Núcleo. Bloqueia o app inteiro; sem rede o app abre | `UpdateRequiredScreen` |
| Raiz do módulo Formulários | `ModuleHeader`: degradê `navyDeep→navy` com um brilho, título branco de 30/36 (tablet 34/40) e contexto abaixo em 15/21, até duas linhas. Alinhamento pelo topo para manter título e ações estáveis. Ação clara de 48 ao lado do botão Módulos de 48; rótulo de ação 15/20. A área clara entra por baixo com raio 28 (`ModuleSheet`) | Início, Avaliações, Salvos, Formulários |
| Listagem de outro módulo | `AppChrome` (título 30 extrabold + status `muted`) + `AppChromeBody` | Dashboards |
| Tela empilhada (detalhe/edição) | `TopBar` navy com voltar | Editor de formulário (abas Modelo · Perguntas · Regras), Avaliação |
| Painel imersivo | `DashboardHeader`: degradê `navyDeep→navy` com brilho suave. Barra com colunas laterais da mesma largura: Voltar à esquerda quando houver, logo Cirurgia ao centro (altura 42, tablet 52), módulos e recarregar juntos à direita. Abaixo, nome do painel e horário alinhados à esquerda. Abas `DashboardTabs` fecham o header | Dashboard (Geral, Alas, Unidades…) |

- Módulo com um único item (ex.: usuário com um só dashboard): a listagem é pulada e o item abre direto, sem um segundo fade. Enquanto isso não se sabe, a entrada mostra o esqueleto do painel (header + `GeralSkeleton`), não cards de lista. No `DashboardHeader`, **Módulos** (`Layers`) e recarregar ficam juntos à direita; Voltar só aparece à esquerda quando há histórico (`showBack`). As duas colunas têm a mesma largura para a logo ficar no centro.
- Fundo da página: `colors.page`. No máximo **um** bloco navy sólido por viewport.
- Navegação principal: ilha flutuante branca (`FloatingTabBar` em `App.tsx`) com **Início · Avaliações · [+] · Salvos · Formulários**. Altura 64 (tablet 68), raio = metade da altura, largura máx. 520 (tablet 640). Indicador `navySoft` com spring até a posição e largura **medidas** da aba ativa (`onLayout`, nunca largura/N). A ilha some no teclado e nos editores.
- Avaliações lista só as salvas (período padrão "Hoje"). No topo, três cards vivos filtram a lista: Quantidade (`navySoft`), Confirmadas (`okSoft`) e Estrelas (`warnSoft`, número `gold`). O card ativo fica branco com borda da cor. Os números são do período e dos filtros, não da página. Salvos é só rascunho, período padrão "Tudo". Formulários volta à barra.
- Os atalhos Hoje/Rascunhos/Estrelas do Início ficam lado a lado na área clara (mesmo card branco). No telefone o ícone fica em cima e o número com o rótulo embaixo, centralizados; no tablet continuam em linha. Hoje abre Avaliações, Rascunhos abre Salvos, Estrelas abre Avaliações no card de estrelas. Não há card de retomar rascunho.
- Tablet: a ilha fica em pé à esquerda (`rail`), com a mesma superfície do telefone: largura 80, raio 28, borda `line`, sombra navy, a 12 da borda e centralizada na altura. No topo, o “+” navy (56×48, raio 16) e um traço fino; abaixo, as abas (64×60, ícone 22 sobre rótulo 11). A aba ativa ganha uma pílula `navySoft` que desliza com spring até a posição medida. O header e o fundo passam por baixo da ilha; o conteúdo recua por `layout.leading` (`contentFrame` centraliza na área livre). Sempre compacta, nas duas orientações. Nos editores a ilha some e o recuo zera.
- Ação principal (Avaliar): `FloatingAction` acoplado ao centro da ilha, subindo `FAB_RISE` (22) acima da borda com anel branco `FAB_RING` (5) que o funde à barra. Sem permissão de avaliar, o slot central some e ficam 4 abas iguais. Telas com ilha reservam `FAB_CLEARANCE` a mais no fim da rolagem.

## 5. Componentes

- **Card de conteúdo** (indicador, meta, gráfico): `white`, `radius.lg`, `padding 16`, borda `hairlineWidth` `line`, `shadowSoft`.
- **Card de lista** (padrão das listas, o mesmo do dashboard): linha, `minHeight 76`, padding 14, `gap 12`, `radius.lg`, borda `line`, `shadowSoft`. Poço 40, raio 12, fundo `navySoft`. Título 15 bold, linha 20. Contexto `muted` 12, 3px abaixo. `ChevronRight` `faint` 18 à direita. Listagens nunca com card navy.
- **Card de formulário** (`FormCard`): superfície branca, borda fina e raio médio, altura mínima 190. Título em `ink` semibold 18/25; status segue o badge de confirmação do `HomeEvaluationCard` (ícone e texto verde em `okSoft`, estado inativo neutro em `fill`). Setor com ícone pequeno e contagens em linha. Rodapé com uma única ação de editar/ver, alvo 48. Sem ação duplicada de responder no cartão; início de avaliação permanece no fluxo principal. Esqueleto preserva essa estrutura.
- **Editor de perguntas** (`FormEditorScreen`): lista com `react-native-sortables` (`Sortable.Grid` 1 coluna + `Animated.ScrollView`). Handle `Sortable.Handle` + `GripVertical` — arrastar só pelas barras (`dragActivationDelay: 0`). Ao iniciar o drag, o card fecha. Ordem em `onDragEnd` (`data`). Setas ↑↓ no card aberto como fallback. Persistência no Salvar (`position`). **Grupo** é `Choice` (sheet): Sem grupo · grupos do formulário · Novo grupo…; ao escolher existente copia `group_name_slim`. Trocar o grupo não rearrange a lista. **Riscos**: faixa-pai “Gerenciamento de Riscos” uma vez; cada bloco com rótulo curto (`group_name_slim`, ex. Risco Flebite); portão com ícone de escudo; perguntas-filhas indentadas.
- **Card de avaliação** (`HomeEvaluationCard`): sem poço à esquerda. Atendimento e leito em marcas suaves; paciente ou nome do setor como título 17/23. Contexto em 14/20, formulário em 13/19. Até dois campos adicionais preenchidos do modelo aparecem na ordem configurada, em uma faixa discreta separada por hairlines, cada um com rótulo muted e valor em 14/19; campos padrão (paciente, setor, atendimento e leito) não se repetem. Em telas estreitas, os campos quebram em duas colunas sem truncar o cartão. Rascunho e confirmação usam marcas compactas em tons semânticos; estrela fica como ícone na linha de identificação. Rodapé separado por hairline agrupa autor e data. O cartão mantém leitura breve e deslize à direita marca ou tira estrela, à esquerda confirma ou desfaz.
- **Atalhos da Home** (Hoje / Rascunhos / Estrelas): três cards lado a lado no padrão de lista compacto — poço 40, número extrabold e rótulo muted.
- **Padrão de dashboard: visão geral → detalhe.** Primeiro o indicador principal, depois os cards de meta. Período em barra de chips **fixa acima da rolagem**, fundo `page`. Sem comparação com período anterior.
- **Indicador principal** (`KpiHero` + `ConformityTiles`): padrão obrigatório de todo card de conformidade novo, na aba Geral, na aba Unidades e em qualquer card novo. A aba Alas mantém o bloco navy do percentual ao lado do histórico. Card branco. À esquerda, título e contexto; à direita, a taxa em 34 extrabold. Abaixo, três tiles da mesma altura: Conformes em `okSoft` (`ShieldCheck`), Não conformes em `dangerSoft` (`ShieldX`), contagem neutra em `fill` (`ClipboardPen`). O ícone fica ao lado do rótulo e o número sai na cor do tom. Sem barra de progresso, sem pontos de legenda e sem tile de Não se aplica. Na pergunta da aba Unidades o neutro se chama Respostas. Na **Geral**, o KPI soma **todas** as respostas dos formulários nativos do painel (vínculo sem `goal` — ex. checklist 1+28), inclusive risco e itens fora de Meta; o padrão `/^meta\b/i` vale só nos cards por meta. Formulários satélite (Meta 5 higiene, Unidades) ficam fora desse total.
- **Card de meta com colunas** (`GoalChartCard`), empilhados em 1 coluna: selo 42 com o losango oficial da meta (`goalIcon`, PNG de 1460 px em `assets/goal-icons`): 1 identificação, 2 comunicação, 3 medicamentos, 4 cirurgia, 5 higiene, 6.1 queda, 6.2 lesão; título 15 bold + "Meta N · X setores", taxa 22 e flag `GoalFlag withTarget` (ex. `Na meta · ≥ 95%`, `Abaixo · ≥ 90%`; Meta 5 usa `Mínima · ≥ 70%` / `Excelência · ≥ 95%`). O limite fica só na flag do cabeçalho — o gráfico não desenha linha de meta. Limites: 1 e 3 e 6.1 ≥ 95%, 2 e 6.2 ≥ 90%, 4 ≥ 85%, 5 mínimo 70% e excelência 95%. Colunas por setor **ordenadas da maior para a menor**, na cor da meta, largura mín. 40 / máx. 72 (centralizadas), quebra em linhas balanceadas; valor **horizontal acima** da coluna (11 bold, com `%`), nome do setor embaixo em até 2 linhas. O primeiro card anima as colunas crescendo de baixo (`scaleY` com `transformOrigin: 'bottom'`, `motion.slow`, escalonadas 35 ms); os seguintes entram na altura final. Sem animação com reduzir movimento. Rodapé com contagens separado por hairline.
- **Ranking** (`RankBars`): barras horizontais 0–100% na ordem recebida; nome em até 2 linhas à esquerda, taxa bold + "sim/base" muted à direita, trilho `fill` alto (14). Sem traço de meta na barra — o limite fica na `GoalFlag` do card.
- **Donut de conformidade** (`ConformityDonut`): anel SVG conforme (`ok`) / N/A (`#c9a227`) / não conforme (`danger`); centro com % conforme.
- **Abas setoriais** (`SectorHistoryView`, tipo `sector_history`): Alas (`/^ALA\b/i`), **CCG e CC** (CENTRO CIRÚRGICO GERAL, CENTRO CIRÚRGICO DA CARDIO, SRPA-CCG) e **Urgência Ortopédica** (`form_ids` 28+18 higiene/Meta 5, setores `/^URGENCIA\s+ORTOPEDICA/iu`). Mesmo UI: histórico sem linha de meta, `GoalFlag withTarget`, badges, PDF. Textos do chip/PDF mudam por aba (`sectorHistoryCopy`). No telefone o herói navy vem antes do histórico; no tablet o histórico fica à esquerda. Mês atual em `navy` (ou na cor da meta filtrada), meses anteriores em `chartSoft` (ou na cor da meta a 45%), como no PDF. Com menos de 4 meses (`MIN_CHART_MONTHS`; NSP/Alas mostra 2), o histórico vira linhas mês a mês (mês, trilho `fill` 16, valor 18 extrabold) em vez de colunas, sem pílula de variação. Badge selecionada: `navySoft` com borda navy de 1,5 (a borda transparente reserva o espaço). Chips de 36 com `CHIP_HIT_SLOP` para alvo de 48. Com 5+ abas o trilho vira scroll horizontal. O filtro de meta recorta a série já carregada; o de setor pede de novo.
- **Aba Análise de Indicadores** (`IndicatorAnalysisView`, tipo `indicator_analysis`, key `analise`): leitura do período no padrão do painel antigo, com os cards do app. Chip de setor no topo; filtro de meta fica no toolbar da tabela (`Choice` chip “Todas as metas”) e recorta no aparelho, sem nova carga. O de setor continua no servidor. Só grupos `/^meta\b/i` (como Geral/Alas); Unidades Assistenciais e outros satélites ficam na aba Unidades, fora dos gráficos. `KpiHero`, a curva sem meta, as barras por setor sem meta e a linha Total usam a mesma conta da Geral: todas as respostas dos formulários nativos, taxa = conformes ÷ (conformes + não conformes). Cards por meta continuam só nos grupos `/^meta\b/i`. `KpiHero` é do período do filtro. Conformidade por mês e por setor empilhadas; a curva mensal cobre os últimos 10 meses até o fim do período (`config.months`), mesmo no Mês atual. Com meta filtrada, `GoalFlag withTarget` no cabeçalho dos cards (mês, setor, detalhe) — gráficos e `RankBars` sem linha/traço de limite. Sem gráfico de volume de avaliações. Barras de % por meta só sem meta filtrada. Tabela **Detalhe por meta** com dropdown de meta no cabeçalho do card; colunas Meta, Conforme, Não conforme, Não se aplica, Total respostas e % Conforme; linha de total só quando há mais de uma meta. A curva mensal é navy (área + pontos), resultado geral ou da meta filtrada. Sem card de metas fora do limite. O nome curto na barra é Análise.
- **Aba Unidades** (`QuestionsAuditView`, tipo `questions_audit`): chip de setor + `KpiHero` + card **Por unidade** com barras horizontais (`RankBars`, maior → menor, cor por faixa ≥90 / ≥70 / abaixo, valor com `%`) + cards por pergunta com `ConformityDonut` numa lista virtualizada (`FlashList`), sem fade por card. O chip de setor fica fixo. Formulário fixo no `config.form_id`, fora do total Geral.
- **Ícone em poço**: quadrado 34–44, raio 11–14, fundo `*Soft` do tom, ícone lucide 16–20, `strokeWidth 2–2.25`.
- **Cartão de indicador** (`MetricCard`): poço de ícone + valor 22 extrabold + rótulo `body` 12 + dica no tom.
- **Botão de ação acoplado** (`FloatingAction`): círculo `navy` 60 (tablet 66, prop `size`), ícone branco ~43% do tamanho, anel branco de 5, brilho sutil no topo, `shadowStrong`. Entra com spring (escala + giro do ícone), halo navy pulsa a cada ~3 s (escala 1.35), encolhe a 0.9 no toque com haptic leve. Sem animação com reduzir movimento.
- **Filtros do painel**: período num trilho `fill` (padding 4, raio pill); o item ativo é uma pílula branca com `shadowSoft` e texto `ink`. Ala e meta usam `Choice variant="chip"` (pill 36, branco; preenchido vira `navy`). Os dois abrem a mesma sheet. Formulários continuam com `Choice` card.
- **Relatório PDF da aba Alas**: chip discreto `PDF` (ícone `Download`) ao lado dos filtros. Uma página A4 paisagem por ALA (ou só a filtrada), copiando a aba Alas: card branco com os 2 últimos meses em linhas (atual em navy ou na cor da meta) + hero navy lado a lado, depois grade de `GoalBadge` sem card (losango na cor da meta, %, rótulo, limite e flag). Respeita o filtro de meta (`goals[]`): série, percentual e avaliações das metas escolhidas, escopo "Meta N" / "N metas" no cabeçalho e no hero, flag `withTarget` com uma meta e badges filtradas em `navySoft` com borda navy. Texto mínimo de 10px; verde da flag em `okStrong`. Uma ALA com 7 metas cabe numa página. Só metas com `rate != null`. Dompdf; share nativo ou fachada no navegador (`?token=`). Estado `Gerando…`; erro em `AlertBox`.
- **Segmentado**: `SlidingSegment` (claro) / `DashboardTabs` (sobre escuro: trilho `rgba(255,255,255,0.08)` raio 16, thumb branco raio 12 que desliza em `motion.base`, ícone 16 + rótulo, alvo 44). Com mais de 4 abas o trilho rola e a pílula acompanha a aba ativa. As outras abas do mesmo período são pedidas em segundo plano, para a troca abrir do cache. O título do header não repete o nome da aba.
- **Auth**: `AuthField` mantém o rótulo visível. Telas de recuperação usam `AuthKeyboardScreen` (canvas `page`). No login, o rótulo fica acima do campo, que usa fundo `page` em repouso e contorno navy sobre branco ao receber foco. O campo Usuário mostra um exemplo de usuário institucional. A senha usa as ações de texto “Mostrar” e “Ocultar” (ver tabela §4).
- **Seleção**: `Choice` (sheet) para listas; nunca `Picker` nativo.
- **Escolhas de resposta** (`answer.tsx`): conformidade e opções curtas. 2–3 rótulos curtos (ex. Sim/Não/N/A) → trilho segmentado (`fill` + segmento branco com `shadowSoft`, glifo colorido). Texto longo (Conforme / Não conforme / Não se aplica) e listas até 10 → `ChoiceCard`: card branco 56+, poço do tom (`ok`/`danger`/`muted`), texto completo cadastrado e rádio à direita. Mais de 10 → `Choice` em sheet. Checkbox multi: cards iguais com caixa. **Portão de risco** (`RiskGateSwitch`): nos blocos “Gerenciamento de Risco – …”, o switch **é** o cabeçalho do grupo (título slim, ex. Broncoaspiração) — sem `SectionHeader` duplicado nem a pergunta-portão listada de novo. Card 76+ com poço `ShieldAlert`/`Check`, selo Risco/Ativo, meta “Toque para mostrar as perguntas” / “Perguntas liberadas — responda abaixo”, switch animado (spring). Um toque libera as perguntas do bloco. No editor, tipo de resposta fica no trilho segmentado; opções em linhas com poço numerado (tom pela label).
- **Botões de ação** (`PrimaryButton` + `FooterBar`): um único sistema. Tons — `solid` (navy, CTA principal), `soft` (`fill` + borda `line`, secundário), `ghost` (texto navy), `ok` / `danger` (estado), `dangerSoft` (destrutiva leve). Tamanhos `sm` 40 / `md` 48 / `lg` 56; raio `lg` (lg→20). Ícone-only = `title=""` + `label` a11y, minWidth 48. Rodapé de editor/avaliação usa `FooterBar` (barra branca, hairline, `shadowSoft` para cima). Rodapé da avaliação numa linha só, todos `lg` (56): **Excluir** `dangerSoft` ícone 56 (só em edição) · **Rascunho** `soft` (novo/rascunho) ou **Confirmar/Confirmada** `okSoft` (salva) · **Salvar** `solid` — Rascunho/Confirmar e Salvar em `flex: 1` cada (50%/50%). Pendência de obrigatórias acima, centralizada, ponto + texto `danger` 12. `PressableScale` aplica `flex`/largura/margem no `Pressable` externo (senão a linha encolhe). Sheets destrutivas usam `danger` + `ghost` para cancelar. Sem quadrados de ícone soltos no rodapé.
- **Vazio / erro**: `EmptyState` (ícone em `navySoft`) e `AlertBox` + ação "Tentar de novo".
- **Gráficos**: desenhados com `View` (sem lib). Valores sempre na horizontal (nunca girados) e sempre com `%` (`formatRate`). Colunas com raio 4–5 no topo, eixo 0–100% à esquerda, grade tracejada `DashedLine`, valor dentro (vertical) ou acima da coluna, rótulos em até 2 linhas. Quebrar em linhas em vez de rolagem horizontal escondida.

## 6. Carregamento (obrigatório em toda tela)

Toda tela nova **já nasce** com esqueleto. Sem esqueleto no formato real, a tela não está pronta.

### Regra de construção

1. Desenhar o esqueleto **no mesmo formato** do conteúdo final (mesmo header, mesmos cards, mesmas faixas). Usar `Skeleton` de `motion.tsx` (e `tone="dark"` só sobre fundo escuro).
2. **Primeira carga / troca de aba / tela ainda sem dados:** esqueleto completo da tela (inclui placeholders dos filtros se eles fazem parte do layout).
3. **Troca de filtro sem cache:** filtros reais ficam montados na barra sticky; só a área de conteúdo vira `*BodySkeleton`, com `DashboardUpdating` (`UpdatingStatus`) acima. Proibido esmaecer o conteúdo (`opacity`) no lugar do esqueleto. Proibido spinner solto no meio da tela.
4. **Cache hit:** mostra na hora e revalida em silêncio (stale-while-revalidate + `requestSeq`).
5. **Pull-to-refresh:** conteúdo permanece; só indicador fino no topo. No painel, o ícone de atualizar do header só gira nesse caso.
6. **Chegada dos dados:** `Reveal` (fade + 8px); respeita reduzir movimento.
7. **Troca de módulo:** uma cena por vez, em fade (`motion.base`). O toque já dispara a primeira leitura; se ela chegou, a tela abre com os dados. Sem cache, entra o esqueleto — nunca "Abrindo" nem spinner no card. Painel único não faz um segundo fade.
8. **Listas em atualização:** `UpdatingStatus` (pílula navySoft + pontos + rótulo) no lugar de pontos soltos; a grade/lista vira esqueleto no formato do card.

### Mapa atual (painel)

| Tela / aba | Primeira carga | Filtro (chips ficam na barra) |
|---|---|---|
| Geral | `GeralSkeleton` | `GeralSkeleton` |
| Alas / CCG e CC / Urgência Ortopédica | `HistorySkeleton` | `HistoryBodySkeleton` |
| Unidades | `AuditSkeleton` | `AuditBodySkeleton` |
| Análise de Indicadores | `AnalysisSkeleton` | `AnalysisBodySkeleton` |
| SCIH higiene | `HygieneSkeleton` | `HygieneBodySkeleton` |

Listas (Home, Avaliações, Formulários, Dashboards): esqueleto no formato do **card de lista** (`SkeletonList`, `FormCardSkeleton` ou cards do painel). Telas de formulário/avaliação: esqueleto das etapas reais (`IdSkeleton`, perguntas, etc.).

Aba nova do painel: criar o par `NomeSkeleton` + `NomeBodySkeleton` em `DashboardLoading.tsx` e plugar no `busy` da view e na primeira carga do `DashboardScreen`.

## 7. Movimento e toque

- Só `transform`/`opacity` com driver nativo; springs para indicadores (damping ~22–24, stiffness ~260–280).
- `AccessibilityInfo.isReduceMotionEnabled` → `setValue` direto.
- `PressableScale` em botões e cards (0.95–0.98). Haptics: `selectionAsync` em troca de aba/segmento, `impactAsync(Light)` em ação principal.

## 8. Listas e desempenho

- Listas longas: FlashList v2 (`getItemType`, keys por índice quando o rótulo repete) ou FlatList afinada (`initialNumToRender`, `windowSize`, `removeClippedSubviews` no Android).
- Linhas/cards `memo` com comparador; callbacks via ref; nada de `FadeIn` por item em listas.

## 9. Acessibilidade

- Alvos ≥ 40–44px; `accessibilityRole`/`State` em abas, botões e chips.
- Cor nunca é a única informação: sempre o número/texto junto.
- Gráficos: cada coluna com `accessibilityLabel` (setor, %, contagem).
- Contraste de texto sobre cor de meta: texto escuro em amarelo/laranja fraco, branco nas demais.

## 10. Registro de mudanças

- 2026-12-07 — Carregamento unificado: `UpdatingStatus` (pílula + pontos + rótulo); painel usa `*BodySkeleton` na troca de filtro (chips na barra sticky); SCIH ganha `HygieneSkeleton`; lista de dashboards e “carregar mais” deixam de usar pontos soltos no meio da tela.
- 2026-12-07 — Responder no tablet: o `TopBar` navy (`navyDeep`) volta no detalhe do painel dividido; `InPaneContext` só evita safe-area/status bar duplicada, sem clarear o header.
- 2026-12-07 — Avaliações no tablet largo vira lista → detalhe sob demanda (M3 list-detail): sem seleção, a lista ocupa a largura toda (sai o painel vazio "Selecione uma avaliação"). Ao tocar num card, a lista estreita para 400 e o detalhe entra como cartão flutuante (raio 24, borda `line`, `shadowStrong`, margem 12) por cima da faixa navy, com `TopBar` navy no detalhe. Entre os dois, vão de 24 com alça 4×48 (`faint`; navy 8×56 ao arrastar): arrasta e prende em lista recolhida / 400 / metade; toque alterna. Detalhe mínimo 480. Fechar a avaliação devolve a lista inteira.
- 2026-12-07 — Avaliações dividida (tablet): uma faixa navy única (`BrandBackdrop`) atravessa lista e detalhe; o header da lista fica sem fundo próprio por cima dela. Os dois lados entram como folhas claras com raio 24, e o traço `line` entre eles só começa abaixo da curva. Sai a faixa navy do tamanho da status bar à direita e a borda vertical de cima a baixo.

- 2026-12-07 — Navegação do tablet: a coluna lateral colada na borda vira uma ilha flutuante vertical, no idioma da ilha do telefone. O header navy passa a ir de ponta a ponta, por trás da ilha; o conteúdo recua por `layout.leading`. A aba ativa usa pílula `navySoft` deslizante; o “+” fica no topo da ilha, sem rótulo.

- 2026-12-04 — PDF das Alas alinhado à aba: filtro de meta, meses em linhas, navy do app no hero, fontes de 8–9 para 9–10/11, flag verde em `okStrong` e badges filtradas destacadas. Com mais de uma meta, a aba e o PDF dizem "N metas".
- 2026-12-04 — Aba Alas (revisão UI UX Pro Max): no telefone o percentual vem antes do histórico; com menos de 4 meses o histórico vira comparação em linhas; mês atual destacado como no PDF; cores do herói e do gráfico no tema (`heroAccent`, `chartSoft`). Acessibilidade: flag "Na meta" e Meta 5 em `okStrong`, "sem dados" em `muted`, badge selecionada com borda navy, chips com alvo de 48, textos pequenos de 10–11 para 11–12 e nome da ala em até 2 linhas.
- 2026-11-17 — Horário do card sem o ponto: `Hoje 16:00`.
- 2026-11-17 — Card de avaliação: atendimento usa a mesma pílula do leito.
- 2026-11-17 — Atendimento e leito viram um par de pílulas (`IdMarks`) no card e na faixa da avaliação. O avaliador permanece só no formulário.
- 2026-11-16 — Drag de perguntas migrado para `react-native-sortables` (GH3/Reanimated 4); sai `draggable-flatlist` (lento/bugado no Android).
- 2026-11-16 — Sortable: removido `autoAdjustOffsetDuringDrag` (bug da lib: arrastava sem reordenar).
- 2026-11-16 — Sortable mais leve: sem scale/opacity/sombra/haptics no drag; summary com `Pressable` simples.
- 2026-11-16 — Riscos no editor (e lead na avaliação): seção-pai “Gerenciamento de Riscos” + rótulos curtos por bloco (não mais o nome longo completo em cada faixa).
- 2026-11-16 — Perf: Avaliações usa esqueleto (não opacity) no filtro; avaliação abre perguntas sem delay artificial; Formulários sem FadeIn por card + requestSeq; dashboard cache hit sem esqueleto; editor com esqueleto de linhas e Salvar só com form carregado.
- 2026-11-16 — Lista Formulários: `FormCard` polido (anel no poço, stats com ícone/número, pílula Inativo, PressableScale) + ritmo da toolbar.
- 2026-11-16 — Editor: campo Grupo virou `Choice` (Sem grupo / existentes / Novo grupo…), em vez de texto livre.
- 2026-11-16 — Editor de formulário: reordenar perguntas por arrastar (handle + `DraggableFlatList`); ↑↓ permanece no card aberto.
- 2026-11-16 — Rodapé da avaliação: Rascunho/Confirmar e Salvar com a mesma largura (50%/50%).
- 2026-11-16 — Portão de risco unificado com o cabeçalho do grupo: `RiskGroupHead` + `RiskGateSwitch` (sem “Gerenciamento de Risco…” + check separados).
- 2026-11-16 — Portão de risco na avaliação: `RiskGateSwitch` com selo, ícone ShieldAlert/Check e switch animado (“Toque para mostrar as perguntas”).
- 2026-11-16 — Login reinventado: navy full-bleed + logo com glow; cartão flutuante (não sheet inferior); sempre vertical (sem colunas no tablet); teclado compacta a marca.
- 2026-11-16 — Login alinhado ao padrão: `AuthField` compartilhado, “Esqueceu?” no rótulo da senha, `AlertBox`, `contentFrame`.
- 2026-11-11 — Documento criado a partir do app: dashboards (header imersivo com logo, abas segmentadas, cartões de indicador, gráficos de colunas por meta, aba Alas), carregamento com esqueletos, ilha de navegação.
- 2026-11-11 — Dashboard único abre direto (sem listagem); `DashboardHeader` ganhou `backKind` para o botão "Trocar módulo" na tela raiz.
- 2026-11-11 — "Avaliar" saiu da ilha de navegação e virou `FloatingAction` (botão redondo flutuante e animado acima da ilha, à direita; a ilha volta a ocupar a largura toda).
- 2026-11-11 — Barra refeita: abas Início · Avaliações · [+] · Rascunhos · Estrelas, com o botão central acoplado (anel branco, sobe 22). Formulários saiu da barra e virou atalho no header do Início. Avaliações mostra só salvas, sem os cartões de status. Versão tablet com ilha 640, abas em linha e botão 66.
- 2026-11-11 — Indicador da aba ativa passou a usar a posição medida de cada aba (antes estimava largura/5 e ficava fora de centro).
- 2026-11-11 — Cards Hoje/Rascunhos/Estrelas do Início: mesma largura via slot + `width:100%` (o `PressableScale` encolhia ao texto) e rótulos em 1 linha com lineHeight fixo.
- 2026-11-11 — Barra: Rascunhos + Estrelas viraram a aba **Salvos** (segmento interno); Formulários voltou à ilha. Ordem: Início · Avaliações · [+] · Salvos · Formulários.
- 2026-11-11 — Card de avaliação: hierarquia paciente/setor → meta → formulário no rodapé muted (antes o nome do formulário competia com o título).
- 2026-11-11 — Dashboard NSP: aba **Unidades** (`questions_audit`, form #23 Unidades Assistenciais) com resumo, barras por unidade e cards com `ConformityDonut` por pergunta. Fora do total Geral.
- 2026-11-11 — `DashboardHeader`: ícone de módulos (`Layers`) ao lado de recarregar; Voltar só quando não é a raiz do módulo.
- 2026-11-11 — Aba Alas: no layout largo, gráfico à esquerda e percentual à direita.
- 2026-11-11 — Aba Geral redesenhada (padrão visão geral → detalhe, pesquisa Impeccable + UI UX Pro Max): `KpiHero` com variação vs período anterior e contagens no mesmo card; metas como `GoalRow` expansível com `RankBars` por setor (pior primeiro) no lugar dos gráficos de colunas; chips de período fixos no topo. Novos: `KpiHero`, `DeltaPill`, `GoalRow`, `RankBars`, `useReduceMotion`. API devolve `previous` e `previous_rate`.
- 2026-11-11 — Geral: metas voltam a ser cards empilhados com colunas por setor (`GoalChartCard`, substitui `GoalRow`): ordenadas maior → menor, valor horizontal acima, linha tracejada da taxa da meta, colunas animadas crescendo de baixo, variação no cabeçalho.
- 2026-11-11 — `DashboardHeader` refeito: barra de produto (logo à esquerda, ações 44 à direita), título estável com o nome do painel, sem kicker em caixa alta e sem onda. `DashboardTabs` vira controle (trilho translúcido, thumb branco). Valores das colunas voltam a mostrar `%`.
- 2026-11-11 — Header: logo maior à esquerda (até 42) e nome do painel à direita, na mesma linha; ações ficam na linha de baixo, à direita.
- 2026-11-12 — Sai a comparação com o período anterior (`DeltaPill`, `previous` / `previous_rate`). O indicador e as metas mostram só a taxa do período escolhido.
- 2026-11-12 — Logos maiores no tablet: Cirurgia no header (80, faixa até 980), SIGHosp no login, módulos e splash, e a marca nas telas de senha.
- 2026-11-12 — Logo do header do dashboard no tablet reduzida de 80 para 52.
- 2026-11-12 — Logo do header alinhada ao centro do nome do painel; o horário de atualização fica na linha de baixo.
- 2026-11-12 — Header do dashboard refeito como uma faixa: a logo centra na coluna nome + horário + ações, com respiro abaixo da status bar, em vez de ficar presa no topo.
- 2026-11-12 — Header vira barra: logo e ações na mesma linha; nome do painel e horário logo abaixo, à esquerda.
- 2026-11-12 — Logo do header centralizada: colunas laterais com a mesma largura (Voltar + módulos à esquerda, recarregar à direita). Nome e horário continuam à esquerda, abaixo.
- 2026-11-12 — Módulos e recarregar voltam a ficar juntos à direita; a coluna esquerda só equilibra a largura (e o Voltar) para a logo permanecer no centro.
- 2026-11-12 — `KpiHero` refeito no padrão de indicador executivo: taxa grande, proporção com os números escritos e dois tiles (Avaliações, Não se aplica). Saem os pontos de legenda.
- 2026-11-12 — `KpiHero`: a barra de progresso sai. Conformes e não conformes viram tiles, na grade 2×2 com Avaliações e Não se aplica.
- 2026-11-12 — `KpiHero`: sai o tile Não se aplica. Ficam Conformes, Não conformes e Avaliações.
- 2026-11-12 — `KpiHero`: os três tiles ficam na mesma linha.
- 2026-11-12 — `KpiHero`: Conformes em verde, Não conformes em vermelho, Avaliações em cinza. A tonalidade cobre o card inteiro.
- 2026-11-12 — `KpiHero`: ícones viram escudo conforme, escudo não conforme e prancheta de avaliação.
- 2026-11-12 — Selo da meta troca o número pelo ícone do tema (identificação, comunicação, medicamento, cirurgia, higiene, queda, lesão). O mesmo conjunto vale na aba Alas; a Meta 1 deixa de usar a mão.
- 2026-11-12 — `KpiHero`: a taxa vai para o canto do título. Os três cards alinham a altura, com ícone ao lado do rótulo e número na cor do tom.
- 2026-11-12 — Gráficos de meta: sai a linha e a legenda "Taxa da meta".
- 2026-11-12 — O card de conformidade (`KpiHero`) vira o padrão das abas Alas e Unidades, inclusive nos cards de pergunta. Alas deixa o bloco navy. Unidades deixa a barra, os pontos e o donut.
- 2026-11-12 — Aba Alas volta ao bloco navy do percentual, com o gráfico à esquerda no tablet. O padrão `KpiHero` fica na Geral, na Unidades e nos cards novos.
- 2026-11-12 — Aba Unidades: filtro de setor em chip; sai o card "Por unidade". O resumo e as perguntas passam a respeitar o setor.
- 2026-11-12 — Aba Unidades: "Por unidade" volta com colunas em vez da barra. Perguntas voltam ao donut. O filtro de setor permanece.
- 2026-11-12 — Filtros do painel: período vira trilho segmentado; ala e meta viram chips (`Choice` chip) em vez de campos de formulário.
- 2026-11-12 — Troca de módulo: fade da cena nova por cima, sem spinner no card. Entrada de um dashboard único usa o esqueleto do painel. O atualizar do header só gira no pull-to-refresh.
- 2026-11-12 — Card de avaliação: o deslize à esquerda confirma (ou desfaz), no mesmo gesto da estrela. Sai a exclusão por deslize.
- 2026-11-12 — Confirmação no card troca o ícone do avatar para o visto verde, como a estrela troca para dourado. Sai o selo "Confirmada".
- 2026-11-12 — A avaliação salva também confirma pelo visto no rodapé: verde preenchido quando confirmada, contorno quando não. Rascunho não confirma.
- 2026-11-12 — Filtro da aba Unidades mantém o chip de setor e troca só o conteúdo pelo esqueleto da auditoria. Sai o esqueleto da Geral e o esmaecimento.
- 2026-11-12 — Cards da Home no padrão do card: `radius.lg`, padding 16, borda `line`, `shadowSoft`. O retomar rascunho segue a hierarquia do card de avaliação.
- 2026-11-12 — O card de lista do dashboard vira o padrão: altura mínima 76, padding 14, poço raio 12, título 15/20, contexto 12. A Home usa esse card.
- 2026-11-12 — Atalhos Hoje, Rascunhos e Estrelas saem do header navy e viram cards de lista na área clara.
- 2026-11-12 — Atalhos da Home ficam lado a lado. Sai o card de retomar rascunho.
- 2026-11-12 — Metas do NSP ganham o limite no indicador e a linha no gráfico. A Meta 5 tem mínimo 70% e excelência 95%.
- 2026-11-12 — Flag da meta: Na meta (verde), Abaixo (vermelho). A Meta 5 usa Mínima (amarelo) ou Excelência (verde).
- 2026-11-12 — Sai o bloco órfão GERENCIAMENTO DE RISCOS (Lesão/Queda): esses riscos ficam só nas Metas 6.1 e 6.2.
- 2026-11-12 — Gerenciamento de riscos: check de identificação abre os itens vinculados (Flebite, Broncoaspiração, Nutricional, Alergia). Itens filhos ficam recuados; desmarcar o check esconde e limpa as respostas do bloco.
- 2026-11-12 — Gerenciamento de riscos: checkbox sem opções vira interruptor (Avaliar este risco); grupo GERENCIAMENTO DE RISCOS entra no portão.
- 2026-11-12 — Badge de confirmada vai para o canto do poço (selo verificado), fora da linha do título.
- 2026-11-12 — Header navy da Home: degradê e brilho como o painel, título Visão geral com o módulo abaixo, botões glass.
- 2026-11-12 — Cards da Home refinados: avaliação com meta em uma linha e rascunho sem pill; atalhos em linha com poço 40 e número extrabold.
- 2026-11-12 — Carregamento vira regra de construção: toda tela nasce com esqueleto no formato real; filtro usa `*BodySkeleton` com chips no lugar. Mapa Geral/Alas/Unidades/Análise na seção 6.
- 2026-11-12 — Filtro da aba Análise mantém os chips e troca o conteúdo pelo esqueleto da própria aba. Sai o esmaecimento e o esqueleto da Geral.
- 2026-11-12 — Conformidade por mês da Análise olha os últimos 10 meses até o fim do período, mesmo no filtro Mês atual.
- 2026-11-12 — Análise: sai Avaliações por mês. Conformidade por mês ocupa o lugar, com faixa verde/vermelha em relação à meta.
- 2026-11-12 — Limites NSP: Meta 5 mínima passa a 70% (excelência 95%). Barras de setor ganham o traço vermelho do limite (Resultado × meta).
- 2026-11-12 — Conformidade por mês da Análise sai da tabela e vira gráfico de linha: resultado, limite tracejado e ponto verde ou vermelho.
- 2026-11-12 — Sai o card Fora do limite da aba Análise. A tabela de metas passa a caber na largura da tela, sem rolagem horizontal.
- 2026-11-12 — Na aba Análise, metas fora do limite mostram quantos pontos faltam e até três setores que puxam a taxa para baixo.
- 2026-11-12 — Aba Análise no dashboard NSP: volume por mês e por setor, conformidade por meta e o detalhe com a flag. Filtros em chip.
- 2026-11-12 — Gráfico de avaliações por mês da Análise ganha eixo, grade tracejada e valor acima da coluna. Barras por setor ficam mais altas.
- 2026-11-12 — Aba Alas: chip PDF gera relatório retrato (uma página por ALA, metas aplicáveis no mês) e abre o compartilhamento.
- 2026-11-12 — PDF das Alas copia o layout da aba: histórico + hero e cards de meta com losango, %, limite e flag.
- 2026-11-12 — Losango das metas no PDF vira PNG (GD): Dompdf não desenhava o SVG/ícone.
- 2026-11-12 — Avaliação no Centro Cirúrgico: esconde 8 perguntas de enfermaria/UTI que caem sempre em N/A (reaplicação TCLE, nutrição, round, box, cabeceira, placa nutricional).
- 2026-11-12 — Login por usuário (`username`); e-mail fica só para recuperação de senha.
- 2026-11-12 — Editor de formulário ganha aba **Regras**: cartões Quando → Então (setor → esconder / mostrar só). A regra do Centro Cirúrgico deixa de ser hardcoded e passa a ser configurável no formulário.
- 2026-11-12 — Aba Regras: escolha de setor e perguntas em sheet com lista virtualizada (sem montar 60+ checkboxes na rolagem).
- 2026-11-12 — Editor: pergunta não se apaga — **Desativar** / **Reativar** (soft delete). Desativada some na avaliação e permanece no histórico.
- 2026-11-12 — Gerenciamento de Riscos vira 4 blocos com portão próprio: Flebite, Broncoaspiração, Nutricional e Alergia Medicamentosa (itens 3.4–3.6 saem da Meta 3). Queda/Lesão ficam só nas Metas 6.1/6.2.
- 2026-11-12 — Botões de resposta (avaliação + editor): trilho segmentado para rótulos curtos; `ChoiceCard` com poço/tom/rádio para conformidade e listas; checkboxes e portão de risco no mesmo idioma visual; chips de tipo e opções do editor no trilho/poço.
- 2026-11-12 — Ações do módulo (Salvar, Rascunho, Confirmar, Excluir, Novo): `PrimaryButton` com tons `ok`/`danger`/`dangerSoft` + `FooterBar` compartilhado; rodapé da avaliação deixa de ser só ícones.
- 2026-11-12 — Portão de risco: sai o `Toggle` aninhado (quebrava o toque); card inteiro vira um switch com trilho visual.
- 2026-11-12 — Rodapé da avaliação em linha única (Excluir · Rascunho/Confirmar · Salvar), tom `okSoft` no Confirmar. Correção no `PressableScale`: layout (`flex`, largura, margem) vai para o `Pressable` externo, consertando botões e trilho segmentado espremidos.
- 2026-11-12 — Confirmar avaliação abre a mesma tela de sucesso (`SuccessMark`), com título "Avaliação confirmada", e Concluir volta à lista; desfazer só mostra aviso.
- 2026-11-13 — Aba Análise: dropdown de metas (`Choice` chip) no toolbar da tabela Detalhe por meta; chip de meta sai da faixa de filtros do topo.
- 2026-11-13 — Aba Análise: sai Unidades Assistenciais dos gráficos (`group_pattern` `/^meta\b/i`; formulários satélite fora do padrão não entram).
- 2026-11-13 — KPI da Geral (e histórico sem filtro de meta na Alas/PDF): todas as respostas dos forms nativos, não só grupos Meta* — alinhado ao BI (ex. out/2026 = 7561 conformes).
- 2026-11-13 — `GoalChartCard`: sai a linha de limite no gráfico; a meta fica clara na flag do card (`Na meta · ≥ 95%` via `GoalFlag withTarget`).
- 2026-11-13 — Alas e Análise no mesmo padrão: flag `withTarget` no card; sem linha de meta no histórico/tendência e sem traço vermelho em `RankBars`.
- 2026-11-13 — Painel NSP: abas **CCG e CC** e **Urgência Ortopédica** (`sector_history` + PDF), no padrão Alas; `form_id` opcional no escopo da aba.
- 2026-11-13 — Urgência Ortopédica inclui Meta 5 (form 18 higiene) no setor da urgência (`form_ids` 28+18).
- 2026-11-13 — Aba `analise` renomeada para **Análise de Indicadores**.
- 2026-11-13 — Ícones das metas 1–6.2: SVG custom (`assets/goal-icons` → `goalIcons.tsx` / `goalIcon`) no app; PNG branco tintado no PDF (`GoalDiamondPng`). Sai Lucide no selo da meta.
- 2026-11-13 — Painel: período fixo acima da rolagem. Geral e Unidades usam lista virtualizada; só o primeiro card da Geral anima as colunas; pergunta da Unidades entra sem fade. Filtro de meta (Análise e histórico) recorta no aparelho.
- 2026-11-13 — Formulários: `FormCard` vira o card de lista (poço, título, `setor · N perguntas`, seta). Sai o rodapé com status e "Abrir".
- 2026-11-13 — Formulários: o nome no card sai em caixa alta, no mesmo `upper` das avaliações.
- 2026-11-13 — Formulários: card ganha perguntas, avaliações, setores permitidos, identificação e data de atualização. Esqueleto no mesmo formato.
- 2026-11-13 — Painel: a pílula das abas desliza até a aba escolhida (também no trilho rolável) e o conteúdo entra com fade. Aba já vista não passa pelo esqueleto.
- 2026-11-13 — Troca de aba: índice `(evaluation_id, question_id, tone)` na soma do painel (Análise 1,1 s → 0,37 s). As outras abas carregam em segundo plano e a troca deixa de esperar um fade.
- 2026-11-13 — Início, Avaliações, Salvos e Formulários compartilham `ModuleHeader` (navy, título e contexto, módulos à direita; Novo em pílula branca). Sai o sino sem ação. A lista clara entra com a curva de 28.
- 2026-11-13 — Troca de módulo: fade de uma cena só. Dois navegadores no mesmo container derrubavam o app. A primeira leitura começa no toque.
- 2026-11-13 — Análise de Indicadores usa a conta da Geral no total (conformes ÷ (conformes + não conformes) dos forms nativos). O módulo de formulários abre na Home.
- 2026-11-13 — Avaliações ganha cards de Quantidade, Confirmadas e Estrelas. Salvos fica só com rascunhos.
- 2026-11-13 — Ícones das metas passam a ser os losangos oficiais do NSP (1460 px). A meta 6, que vinha junta, foi separada em queda e lesão.
- 2026-11-17 — Atualização obrigatória: tela cheia no canvas do login, cartão branco e botão “Baixar atualização”. Sem rede o app segue.
- 2026-11-17 — A atualização baixa o APK dentro do app, com barra de progresso, e abre o instalador do Android.
- 2026-11-17 — No telefone, atalhos do Início empilham ícone e texto, os filtros de formulário e setor ficam um embaixo do outro, e o texto Android perde a folga que o deixava baixo.
- 2026-11-17 — Painel no telefone: tiles do KPI com rótulo centralizado, flag da meta abaixo do título, abas com ícone sobre o nome, histórico das alas com colunas que rolam e metas em duas colunas.
- 2026-11-17 — A logo do painel ganha respiro em relação aos botões de módulos e recarregar.
- 2026-11-17 — A pílula de quem fez a auditoria fica com avatar 22, iniciais brancas e nome sempre escuro. A cor do avatar continua estável pelo nome.
- 2026-11-17 — A pílula de quem fez a auditoria volta ao card, abaixo do formulário.
