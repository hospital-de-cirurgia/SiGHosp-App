import Svg, { Path, Rect } from 'react-native-svg'
import { LayoutDashboard } from 'lucide-react-native'
import { dashboardIconKey } from '../api/dashboards'
import { colors } from '../theme'

/** Desenhos reproduzidos dos SVGs em assets/dashboard-icons para renderização local. */
export function DashboardCardIcon({ dashboardName }: { dashboardName: string }) {
  const key = dashboardIconKey(dashboardName)
  const stroke = colors.navy

  if (key === 'nsp') {
    return (
      <Svg accessible={false} width={24} height={24} viewBox="0 0 64 64" fill="none">
        <Path d="M32 7L51 14V31C51 43.5 42.8 52.2 32 57C21.2 52.2 13 43.5 13 31V14L32 7Z" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M20 39L28 31L34 36L44 25" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M38 25H44V31" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    )
  }

  if (key === 'scih') {
    return (
      <Svg accessible={false} width={24} height={24} viewBox="0 0 64 64" fill="none">
        <Path d="M19 9C19 9 25.8 16.8 25.8 21.2C25.8 24.96 22.76 28 19 28C15.24 28 12.2 24.96 12.2 21.2C12.2 16.8 19 9 19 9Z" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        <Rect x={13} y={39} width={9} height={15} rx={2} stroke={stroke} strokeWidth={2.5} />
        <Rect x={27.5} y={31} width={9} height={23} rx={2} stroke={stroke} strokeWidth={2.5} />
        <Rect x={42} y={18} width={9} height={36} rx={2} stroke={stroke} strokeWidth={2.5} />
        <Path d="M9 54H55" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    )
  }

  return <LayoutDashboard color={colors.navy} size={24} strokeWidth={1.8} />
}
