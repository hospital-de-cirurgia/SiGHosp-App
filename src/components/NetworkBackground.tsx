import { useEffect, useMemo, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native'
import Svg, { Circle, Defs, Line, RadialGradient, Stop, Rect } from 'react-native-svg'
import { colors, motion } from '../theme'

type Node = { x: number; y: number; r: number }
type Link = { x1: number; y1: number; x2: number; y2: number; opacity: number }

/** Distribuição orgânica (constelação), não grade rígida. */
function seedConstellation(width: number, height: number, count: number, seed: number, linkDistance: number, maxLinks = 3) {
  const nodes: Node[] = Array.from({ length: count }, (_, index) => {
    const n = index + seed * 17
    const x = ((n * 0.6180339887) % 1) * width * 0.86 + width * 0.07
    const y = ((((n * 0.3819660113 + seed * 0.13) % 1) + ((n * 0.27) % 1) * 0.35) % 1) * height * 0.82 + height * 0.08
    return {
      x,
      y,
      r: 1.4 + ((index + seed) % 4) * 0.45,
    }
  })

  const links: Link[] = []
  for (let i = 0; i < nodes.length; i += 1) {
    const candidates: { j: number; distance: number }[] = []
    for (let j = i + 1; j < nodes.length; j += 1) {
      const distance = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)
      if (distance < linkDistance) candidates.push({ j, distance })
    }
    candidates
      .sort((a, b) => a.distance - b.distance)
      .slice(0, maxLinks)
      .forEach(({ j, distance }) => {
        links.push({
          x1: nodes[i].x,
          y1: nodes[i].y,
          x2: nodes[j].x,
          y2: nodes[j].y,
          opacity: (1 - distance / linkDistance) * 0.5,
        })
      })
  }

  return { nodes, links }
}

function loopSin(value: Animated.Value, duration: number, delay = 0) {
  const soft = Easing.bezier(0.37, 0, 0.63, 1)
  return Animated.loop(
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(value, { toValue: 1, duration, easing: soft, useNativeDriver: motion.native }),
      Animated.timing(value, { toValue: 0, duration, easing: soft, useNativeDriver: motion.native }),
    ]),
  )
}

function GraphLayer({
  width,
  height,
  nodes,
  links,
  stroke,
  nodeFill,
  haloFill,
  strokeScale = 1,
}: {
  width: number
  height: number
  nodes: Node[]
  links: Link[]
  stroke: string
  nodeFill: string
  haloFill: string
  strokeScale?: number
}) {
  return (
    <Svg height={height} style={StyleSheet.absoluteFill} width={width}>
      {links.map((link, index) => (
        <Line
          key={`l-${index}`}
          stroke={stroke}
          strokeOpacity={link.opacity * strokeScale}
          strokeWidth={1}
          x1={link.x1}
          x2={link.x2}
          y1={link.y1}
          y2={link.y2}
        />
      ))}
      {nodes.map((node, index) => (
        <Circle key={`h-${index}`} cx={node.x} cy={node.y} fill={haloFill} fillOpacity={0.22} r={node.r * 3.2} />
      ))}
      {nodes.map((node, index) => (
        <Circle key={`c-${index}`} cx={node.x} cy={node.y} fill={nodeFill} r={node.r} />
      ))}
    </Svg>
  )
}

/**
 * Fundo tipo constelação / plexus:
 * deriva lenta, conexões que reformam via crossfade entre fases,
 * sem setState por frame (driver nativo).
 */
export function NetworkBackground({ tone = 'dark' }: { tone?: 'dark' | 'light' } = {}) {
  const light = tone === 'light'
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const [size, setSize] = useState({ width: screenWidth, height: screenHeight })
  const [reduceMotion, setReduceMotion] = useState(false)

  const palette = light
    ? {
        base: colors.page,
        glowCore: colors.navySoft,
        glowMid: colors.navyMist,
        glowEdge: colors.page,
        stroke: colors.brandGlow,
        node: colors.navy,
        halo: colors.navySoft,
        farNode: colors.navy,
        twinkle: colors.navy,
        vignette: colors.page,
      }
    : {
        base: colors.dark,
        glowCore: colors.brandGlow,
        glowMid: colors.navy,
        glowEdge: colors.dark,
        stroke: colors.brandGlow,
        node: colors.navySoft,
        halo: colors.navy,
        farNode: colors.brandGlow,
        twinkle: colors.white,
        vignette: colors.dark,
      }

  const [phase] = useState(() => new Animated.Value(0))
  const [drift] = useState(() => new Animated.Value(0))
  const [driftFar] = useState(() => new Animated.Value(0))
  const [glow] = useState(() => new Animated.Value(0))
  const [twinkle] = useState(() => new Animated.Value(0))

  const far = useMemo(() => seedConstellation(size.width, size.height, 14, 2, 150, 2), [size.width, size.height])
  const nearA = useMemo(() => seedConstellation(size.width, size.height, 22, 5, 128, 3), [size.width, size.height])
  const nearB = useMemo(() => seedConstellation(size.width, size.height, 22, 9, 128, 3), [size.width, size.height])

  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (alive) setReduceMotion(enabled)
      })
      .catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion)
    return () => {
      alive = false
      sub?.remove?.()
    }
  }, [])

  useEffect(() => {
    if (reduceMotion) {
      phase.setValue(0)
      drift.setValue(0.5)
      driftFar.setValue(0.5)
      glow.setValue(0.5)
      twinkle.setValue(0.5)
      return
    }

    const soft = Easing.bezier(0.37, 0, 0.63, 1)
    const animations = [
      // Crossfade entre duas topologias = rede “se reformando”
      Animated.loop(
        Animated.sequence([
          Animated.timing(phase, { toValue: 1, duration: 3200, easing: soft, useNativeDriver: motion.native }),
          Animated.timing(phase, { toValue: 0, duration: 3200, easing: soft, useNativeDriver: motion.native }),
        ]),
      ),
      loopSin(drift, 5200),
      loopSin(driftFar, 7800, 200),
      loopSin(glow, 3600),
      loopSin(twinkle, 1400, 120),
    ]
    animations.forEach((item) => item.start())
    return () => animations.forEach((item) => item.stop())
  }, [drift, driftFar, glow, phase, reduceMotion, twinkle])

  function onLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout
    if (width > 0 && height > 0 && (Math.abs(width - size.width) > 2 || Math.abs(height - size.height) > 2)) {
      setSize({ width, height })
    }
  }

  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] })
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] })
  const glowX = glow.interpolate({ inputRange: [0, 1], outputRange: [-8, 9] })
  const glowY = glow.interpolate({ inputRange: [0, 1], outputRange: [5, -6] })

  const farOpacity = driftFar.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.4] })
  const farX = driftFar.interpolate({ inputRange: [0, 1], outputRange: [10, -11] })
  const farY = driftFar.interpolate({ inputRange: [0, 1], outputRange: [-7, 8] })

  const nearX = drift.interpolate({ inputRange: [0, 1], outputRange: [-9, 8] })
  const nearY = drift.interpolate({ inputRange: [0, 1], outputRange: [7, -8] })
  const nearScale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] })

  const phaseA = phase.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0.15] })
  const phaseB = phase.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.9] })
  const twinkleOpacity = twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.75] })

  const glowCoreOpacity = light ? '0.85' : '0.26'
  const glowMidOpacity = light ? '0.55' : '0.46'
  const farStrokeScale = light ? 0.35 : 0.55
  const twinkleFill = light ? 0.35 : 0.55
  const vignetteEdge = light ? '0.35' : '0.72'

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.base }]} />

      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: glowOpacity,
            transform: [{ translateX: glowX }, { translateY: glowY }, { scale: glowScale }],
          },
        ]}
      >
        <Svg height={size.height} style={StyleSheet.absoluteFill} width={size.width}>
          <Defs>
            <RadialGradient cx="46%" cy="32%" id="glowMain" r="66%">
              <Stop offset="0%" stopColor={palette.glowCore} stopOpacity={glowCoreOpacity} />
              <Stop offset="48%" stopColor={palette.glowMid} stopOpacity={glowMidOpacity} />
              <Stop offset="100%" stopColor={palette.glowEdge} stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Circle cx={size.width * 0.46} cy={size.height * 0.3} fill="url(#glowMain)" r={Math.max(size.width, size.height) * 0.56} />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: farOpacity,
            transform: [{ translateX: farX }, { translateY: farY }],
          },
        ]}
      >
        <GraphLayer
          haloFill={palette.halo}
          height={size.height}
          links={far.links}
          nodeFill={palette.farNode}
          nodes={far.nodes}
          stroke={palette.stroke}
          strokeScale={farStrokeScale}
          width={size.width}
        />
      </Animated.View>

      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: phaseA,
            transform: [{ translateX: nearX }, { translateY: nearY }, { scale: nearScale }],
          },
        ]}
      >
        <GraphLayer
          haloFill={palette.halo}
          height={size.height}
          links={nearA.links}
          nodeFill={palette.node}
          nodes={nearA.nodes}
          stroke={palette.stroke}
          width={size.width}
        />
      </Animated.View>

      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: phaseB,
            transform: [{ translateX: nearX }, { translateY: nearY }, { scale: nearScale }],
          },
        ]}
      >
        <GraphLayer
          haloFill={palette.halo}
          height={size.height}
          links={nearB.links}
          nodeFill={palette.node}
          nodes={nearB.nodes}
          stroke={palette.stroke}
          width={size.width}
        />
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: twinkleOpacity }]}>
        <Svg height={size.height} style={StyleSheet.absoluteFill} width={size.width}>
          {nearA.nodes
            .filter((_, index) => index % 3 === 0)
            .map((node, index) => (
              <Circle key={`t-${index}`} cx={node.x} cy={node.y} fill={palette.twinkle} fillOpacity={twinkleFill} r={light ? 1.4 : 1.1} />
            ))}
        </Svg>
      </Animated.View>

      <Svg height={size.height} pointerEvents="none" style={StyleSheet.absoluteFill} width={size.width}>
        <Defs>
          <RadialGradient cx="50%" cy="45%" id="vignette" r="72%">
            <Stop offset="55%" stopColor={palette.vignette} stopOpacity="0" />
            <Stop offset="100%" stopColor={palette.vignette} stopOpacity={vignetteEdge} />
          </RadialGradient>
        </Defs>
        <Rect fill="url(#vignette)" height={size.height} width={size.width} x={0} y={0} />
      </Svg>
    </View>
  )
}
