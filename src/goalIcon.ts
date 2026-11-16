import type { ComponentType } from 'react'
import { goalNumber, type GoalRef } from './api/dashboards'
import {
  Meta1Icon,
  Meta2Icon,
  Meta3Icon,
  Meta4Icon,
  Meta5Icon,
  Meta61Icon,
  Meta62Icon,
  MetaFallbackIcon,
  type GoalGlyphProps,
} from './goalIcons'

export type GoalIcon = ComponentType<GoalGlyphProps>

/** Ícone custom da meta internacional de segurança do paciente, pelo número ("1", "6.2"). */
const GOAL_ICONS: Record<string, GoalIcon> = {
  '1': Meta1Icon,
  '2': Meta2Icon,
  '3': Meta3Icon,
  '4': Meta4Icon,
  '5': Meta5Icon,
  '6.1': Meta61Icon,
  '6.2': Meta62Icon,
}

export function goalIcon(goal: Pick<GoalRef, 'short' | 'name'>): GoalIcon {
  const number = goalNumber(goal)
  return (number && GOAL_ICONS[number]) || MetaFallbackIcon
}
