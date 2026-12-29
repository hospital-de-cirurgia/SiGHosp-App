import { Dimensions, Platform } from 'react-native'

/**
 * SIGHosp 60-30-10 — fonte única de cor.
 *
 * 60% `#FFFFFF`: base (`page`, `white`), fundo geral e áreas de respiro.
 * 30% `#10182B` (`navy`): títulos, textos, cabeçalho, rodapé e cartões escuros.
 * 10% `#0066CC` (`accent`): botões, ícones, links importantes e detalhes no claro (5,57:1 no branco, texto branco).
 * Sobre `navy`, usa-se o par luminoso `#38BDF8` (`accentOnDark`, 8,25:1 no navy) com texto/ícone `onAccentOnDark` (`#10182B`).
 *
 * Apoio: `#F4F6F8` (`surface`, seções e cartões claros), `#DCE1E8` (`line`, bordas e divisores),
 * `#5C6472` (`muted`, texto secundário) e `#0052A3` (`accentDeep`, toque e seleção no claro).
 *
 * `gold` (`#D4AF37`) fica reservado apenas para semântica (estrelas de favoritos e gráficos).
 */
export const colors = {
  // Destaque
  accent: '#0066CC',
  onAccent: '#FFFFFF',
  accentDeep: '#0052A3', // 7,6:1 no branco: toque, seleção e ícones profundos
  accentSoft: '#E8F1FA', // fundo azul suave para ícones e destaques (4,88:1 com accent)
  accentOnDark: '#38BDF8', // 8,25:1 no navy: destaque luminoso sobre fundo escuro
  onAccentOnDark: '#10182B', // 8,25:1 sobre accentOnDark
  accentOnDarkPressed: '#0EA5E9',

  // Principal
  navy: '#10182B',
  navyDeep: '#10182B',
  navySoft: '#eceef2',
  navyMist: '#F4F6F8',
  brandGlow: '#38BDF8',

  // Texto (sobre claro) — muted ≥4.5:1 em branco (WCAG AA)
  ink: '#10182B',
  body: '#343b4f',
  muted: '#5C6472',
  faint: '#a7abb7', // só decorativo / ícones; não usar em texto essencial

  // Superfície clara
  line: '#DCE1E8',
  lineSoft: '#DCE1E8',
  fieldOutline: '#767b89',
  fill: '#F4F6F8',
  page: '#ffffff',
  white: '#ffffff',
  surfaceRaised: '#ffffff',
  surface: '#F4F6F8', // cartões e seções claras
  navigationSelected: '#eceef2',

  // Superfície escura
  dark: '#10182B',
  backdrop: 'rgba(16, 24, 43, 0.40)',
  darkLift: 'rgba(255,255,255,0.08)',
  darkLiftStrong: 'rgba(255,255,255,0.14)',
  onDark: '#ffffff',
  onDarkMuted: 'rgba(255,255,255,0.68)',
  onDarkFaint: 'rgba(255,255,255,0.38)',

  // Estado
  danger: '#c0392b',
  dangerSoft: '#fdecea',
  dangerOnDark: '#f0a39a',
  ok: '#1f8a5b',
  okStrong: '#17704a', // texto verde pequeno e sobre okSoft (≥5:1); `ok` dá 3,9:1 em okSoft
  okSoft: '#e6f5ee',
  warn: '#8a5200', // ≥4.5:1 em branco e warnSoft
  warnSoft: '#fff4e0',
  gold: '#D4AF37', // estrelas e linha de excelência
  naRing: '#c9a227', // anel “Não se aplica” nos donuts (BI legado)

  // Abas setoriais
  chartSoft: '#8a91a6', // meses anteriores; o mês atual vai em navy ou na cor da meta

  /** @deprecated use `navy` */
  blue: '#10182B',
}

export const font = {
  regular: 'SourceSans3_400Regular',
  medium: 'SourceSans3_500Medium',
  semibold: 'SourceSans3_600SemiBold',
}

// Tablet (menor lado ≥ 600 dp) é lido à distância do braço: cada papel sobe um degrau.
const screen = Dimensions.get('screen')
const TABLET = Math.min(screen.width, screen.height) >= 600

function step(phone: [number, number], tablet: [number, number]) {
  const [fontSize, lineHeight] = TABLET ? tablet : phone
  return { fontSize, lineHeight }
}

/** Escala por papel. Peso e cor ficam no estilo de quem usa; números grandes têm tamanho próprio. */
export const typography = {
  micro: step([11, 14], [12, 15]), // selos e eixos
  meta: step([13, 18], [14, 19]), // datas, contagens, rótulos de campo
  label: step([14, 20], [15, 20]), // botões, chips, segmentos, abas
  secondary: step([15, 21], [16, 22]), // contexto, descrições, valores
  body: step([16, 23], [17, 25]), // texto corrido e campos
  itemTitle: step([17, 23], [18, 25]), // paciente, formulário, título de cartão
  section: step([18, 24], [20, 26]), // título de seção
  pageTitle: step([22, 28], [24, 30]), // topo de tela e de sheet
}

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 }

export const listSurface = {
  backgroundColor: colors.surface,
  borderColor: colors.line,
  borderWidth: 1,
  borderRadius: radius.lg,
}

export const shadowSoft = {
  shadowColor: colors.navy,
  shadowOpacity: 0.05,
  shadowRadius: 4,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
}

/** Superfície única de todo card de dashboard (KPI, gráficos, tabelas, rankings). */
export const dashboardCardSurface = {
  ...listSurface,
  ...shadowSoft,
}

/** Superfície compartilhada pelos cards de metas, em sintonia com o relatório. */
export const goalCardSurface = {
  ...dashboardCardSurface,
  borderTopWidth: 3,
}

export const shadow = {
  shadowColor: colors.navy,
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 2,
}

export const shadowStrong = {
  shadowColor: colors.navy,
  shadowOpacity: 0.14,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 12 },
  elevation: 6,
}

export const motion = {
  fast: 160,
  base: 260,
  slow: 420,
  stagger: 0,
  native: Platform.OS !== 'web',
}
