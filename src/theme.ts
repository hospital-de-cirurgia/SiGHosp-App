import { Platform } from 'react-native'

/**
 * Soft clinical navy — fonte única SIGHosp.
 *
 * Brand = navy. Não introduzir ciano/roxo/coral fora destes tokens.
 * Canvas claro (`page`) + cards `white`; navy só em ação / herói / badge.
 * Poços e chips off = `navySoft`. Listagens nunca usam navy sólido de fundo.
 * Login imersivo: `dark` + lifts + `onDark*` / `brandGlow`.
 */
export const colors = {
  // Brand
  navy: '#25335d',
  navyDeep: '#1a2547',
  navySoft: '#e8ecf6',
  navyMist: '#f0f3fa',
  brandGlow: '#8fa3d4',

  // Texto (sobre claro) — muted ≥4.5:1 em branco (WCAG AA)
  ink: '#141a2e',
  body: '#3b4256',
  muted: '#5f677a',
  faint: '#a9b0c0', // só decorativo / ícones; não usar em texto essencial

  // Superfície clara (gelo clínico)
  line: '#dde3ef',
  lineSoft: '#e8edf6',
  fieldOutline: '#777d87',
  fill: '#eef1f8',
  page: '#f4f6f9',
  white: '#ffffff',
  surfaceRaised: '#f9fbff',
  navigationSurface: '#f3f6fc',
  navigationSelected: '#dfe8fa',
  navigationTabSelected: '#c3d2f1',
  navigationTabOutline: '#9db3df',

  // Superfície escura / imersiva
  dark: '#121a33',
  darkLift: 'rgba(255,255,255,0.08)',
  darkLiftStrong: 'rgba(255,255,255,0.14)',
  onDark: '#ffffff',
  onDarkMuted: 'rgba(255,255,255,0.62)',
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
  gold: '#d9a52f',

  // Abas setoriais (mesmos valores do PDF)
  heroAccent: '#ff8a3d', // percentual no herói navy
  chartSoft: '#7795c9', // meses anteriores; o mês atual vai em navy ou na cor da meta

  /** @deprecated use `navy` */
  blue: '#25335d',
}

export const font = {
  regular: 'SourceSans3_400Regular',
  medium: 'SourceSans3_500Medium',
  semibold: 'SourceSans3_600SemiBold',
  bold: 'SourceSans3_700Bold',
  extrabold: 'SourceSans3_800ExtraBold',
  display: 'SourceSans3_800ExtraBold',
}

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 }

export const listSurface = {
  backgroundColor: colors.surfaceRaised,
  borderColor: colors.line,
  borderWidth: 1,
  borderRadius: radius.lg,
}

/** Superfície compartilhada pelos cards de metas, em sintonia com o relatório. */
export const goalCardSurface = {
  backgroundColor: colors.surfaceRaised,
  borderColor: colors.line,
  borderWidth: 1,
  borderTopWidth: 3,
  borderRadius: radius.md,
}

export const shadow = {
  shadowColor: colors.navy,
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 2,
}

/** Cards de lista / campos — alinhado a EvaluationCard */
export const shadowSoft = {
  shadowColor: colors.navy,
  shadowOpacity: 0.05,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 1,
}

export const shadowStrong = {
  shadowColor: colors.navy,
  shadowOpacity: 0.22,
  shadowRadius: 22,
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
