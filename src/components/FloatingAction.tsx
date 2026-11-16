import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { PressableScale } from './motion'
import { colors, motion, shadowStrong } from '../theme'

export const FAB_SIZE = 60
export const FAB_SIZE_TABLET = 66
/** Espessura do anel branco que funde o botão à ilha de navegação. */
export const FAB_RING = 5
/** Quanto o botão acoplado sobe acima da borda superior da ilha. */
export const FAB_RISE = 22
/** Altura extra que as telas com ilha reservam no fim da rolagem para o botão não cobrir conteúdo. */
export const FAB_CLEARANCE = FAB_RISE

type Props = {
  icon: LucideIcon
  label: string
  hint?: string
  size?: number
  reduceMotion: boolean
  onPress: () => void
}

/**
 * Ação principal acoplada ao centro da ilha de navegação: entra com spring e respira com um
 * halo navy em intervalos (pausa entre pulsos para não cansar). Sem animação com reduzir movimento.
 */
export function FloatingAction({ icon: Icon, label, hint, size = FAB_SIZE, reduceMotion, onPress }: Props) {
  const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current
  const pulse = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (reduceMotion) {
      enter.setValue(1)
      return
    }
    const animation = Animated.spring(enter, { toValue: 1, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: motion.native })
    animation.start()
    return () => animation.stop()
  }, [enter, reduceMotion])

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: motion.native }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: motion.native }),
        Animated.delay(1800),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse, reduceMotion])

  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] })
  const rotate = enter.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] })
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] })
  const haloOpacity = pulse.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.28, 0] })
  const outer = size + FAB_RING * 2
  const round = (value: number) => ({ width: value, height: value, borderRadius: value / 2 })

  return (
    <Animated.View style={[styles.wrap, round(outer), { opacity: enter, transform: [{ scale }] }]}>
      <Animated.View pointerEvents="none" style={[styles.halo, round(size), { opacity: haloOpacity, transform: [{ scale: haloScale }] }]} />
      <View style={[styles.ring, round(outer)]}>
        <PressableScale
          accessibilityHint={hint}
          accessibilityLabel={label}
          accessibilityRole="button"
          hitSlop={6}
          scaleTo={0.9}
          style={[styles.button, round(size)]}
          onPress={onPress}
        >
          <View pointerEvents="none" style={[styles.sheen, { height: size / 2, borderTopLeftRadius: size / 2, borderTopRightRadius: size / 2 }]} />
          <Animated.View style={{ transform: [{ rotate }] }}>
            <Icon color={colors.white} size={Math.round(size * 0.43)} strokeWidth={2.5} />
          </Animated.View>
        </PressableScale>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', backgroundColor: colors.navy },
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    shadowColor: colors.navy,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -2 },
    elevation: 9,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navy,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.navyDeep,
    ...shadowStrong,
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    opacity: 0.08,
  },
})
