import type { ReactNode } from 'react'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

export type GlyphProps = {
  color?: string
  size?: number
  strokeWidth?: number
}

type Draw = (color: string, strokeWidth: number) => ReactNode

function glyph(draw: Draw) {
  return function SighospGlyph({ color = '#10182B', size = 24, strokeWidth = 2.15 }: GlyphProps) {
    return (
      <Svg accessible={false} fill="none" height={size} viewBox="0 0 24 24" width={size}>
        {draw(color, strokeWidth)}
      </Svg>
    )
  }
}

const cap = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

/** Casa da unidade: telhado, janela e porta, silhueta legível na ilha. */
export const InicioIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M3.8 11.2L12 4.2L20.2 11.2" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M6.2 10.4V19.8H17.8V10.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Rect height={3.2} rx={0.5} stroke={color} strokeWidth={strokeWidth} width={3.2} x={8} y={12.4} />
    <Path d="M13.2 19.8V15.2H16.4V19.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Prancheta de auditoria com visto. */
export const AvaliacoesIcon = glyph((color, strokeWidth) => (
  <>
    <Rect height={3.2} rx={1} stroke={color} strokeWidth={strokeWidth} width={6.4} x={8.8} y={2.6} />
    <Rect height={15.4} rx={1.7} stroke={color} strokeWidth={strokeWidth} width={11.6} x={6.2} y={5} />
    <Path d="M8.8 12.4L11.1 14.7L15.6 9.6" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M9.2 17.4H14.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Folha incompleta: canto dobrado, lápis e linha aberta. */
export const RascunhosIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M6.8 3.4H14.2L18.8 8V20.6H6.8V3.4Z" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M14.2 3.4V8H18.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M9.2 12.2H13.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M9.4 17.2L15.6 11" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M15.6 11L17.2 12.6" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Duas folhas empilhadas, a da frente com cabeçalho de formulário. */
export const FormulariosIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M9.2 3.8H18.8V16.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M5.2 7H15.4V20.4H5.2V7Z" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M5.2 10.4H15.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M7.6 13.8H13" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M7.6 16.8H11.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Mais: nova avaliação. */
export const NovaAvaliacaoIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M12 5.2V18.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M5.2 12H18.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Quatro módulos, o atual marcado. */
export const ModulosIcon = glyph((color, strokeWidth) => (
  <>
    <Rect fill={color} fillOpacity={0.22} height={6.3} rx={1.4} stroke={color} strokeWidth={strokeWidth} width={6.3} x={4.4} y={4.4} />
    <Rect height={6.3} rx={1.4} stroke={color} strokeWidth={strokeWidth} width={6.3} x={13.3} y={4.4} />
    <Rect height={6.3} rx={1.4} stroke={color} strokeWidth={strokeWidth} width={6.3} x={4.4} y={13.3} />
    <Rect height={6.3} rx={1.4} stroke={color} strokeWidth={strokeWidth} width={6.3} x={13.3} y={13.3} />
  </>
))

export const BuscaIcon = glyph((color, strokeWidth) => (
  <>
    <Circle cx={10.6} cy={10.6} r={5.5} stroke={color} strokeWidth={strokeWidth} />
    <Path d="M14.7 14.7L19.5 19.5" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Recorte: três faixas que estreitam, sem os sliders genéricos. */
export const RecorteIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M4.4 7H19.6" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M4.4 12H14.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M4.4 17H10.2" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Rect height={3.2} rx={0.7} stroke={color} strokeWidth={strokeWidth} width={3.2} x={16.2} y={10.4} />
  </>
))

export const PeriodoIcon = glyph((color, strokeWidth) => (
  <>
    <Rect height={14.4} rx={1.7} stroke={color} strokeWidth={strokeWidth} width={16.2} x={3.9} y={5.4} />
    <Path d="M3.9 10H20.1" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M8 3.7V7.1" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M16 3.7V7.1" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M8 14.6H16" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

/** Planta da unidade: três salas, para não repetir a casa de Início. */
export const SetorIcon = glyph((color, strokeWidth) => (
  <>
    <Rect height={14.4} rx={1.6} stroke={color} strokeWidth={strokeWidth} width={14.4} x={4.8} y={4.8} />
    <Path d="M12 4.8V19.2" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M12 12H19.2" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

export const FormularioIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M6.6 3.6H17.4V20.4H6.6V3.6Z" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M6.6 8H17.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M9.2 12.1H14.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M9.2 15.7H13.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

export const SituacaoIcon = glyph((color, strokeWidth) => (
  <>
    <Rect height={14.2} rx={2.2} stroke={color} strokeWidth={strokeWidth} width={14.2} x={4.9} y={4.9} />
    <Path d="M8.4 12.2L10.8 14.6L15.7 9.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

export const OrdenarIcon = glyph((color, strokeWidth) => (
  <>
    <Path d="M4.6 7H14.6" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M4.6 12H12.2" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M4.6 17H9.8" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M18.2 6.6V17.6" stroke={color} strokeWidth={strokeWidth} {...cap} />
    <Path d="M16.1 15.4L18.2 17.6L20.3 15.4" stroke={color} strokeWidth={strokeWidth} {...cap} />
  </>
))

export const EstrelaIcon = glyph((color, strokeWidth) => (
  <Path
    d="M12 3.7L14.2 9.1L20 9.5L15.5 13.2L16.9 18.9L12 15.8L7.1 18.9L8.5 13.2L4 9.5L9.8 9.1Z"
    stroke={color}
    strokeWidth={strokeWidth}
    {...cap}
  />
))

export const LenteIcon = AvaliacoesIcon
