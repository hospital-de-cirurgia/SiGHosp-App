import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { Image as ImageIcon } from 'lucide-react-native'
import { colors, radius } from '../theme'

export function normalizeQuestionIconUrl(value: string): string | null {
  const candidate = value.trim()
  if (!candidate || candidate.length > 2048) return null
  try {
    const parsed = new URL(candidate)
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return null
    return candidate
  } catch {
    return null
  }
}

export function QuestionIcon({ uri, size = 32 }: { uri?: string | null; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const value = uri?.trim() ?? ''
  if (!value) return null

  const imageUrl = normalizeQuestionIconUrl(value)
  const showImage = imageUrl !== null && failedUrl !== imageUrl
  const glyphSize = Math.round(size * 0.65)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.frame, { width: size, height: size, borderRadius: radius.sm }]}
    >
      {showImage ? (
        <Image
          cachePolicy="disk"
          contentFit="contain"
          onError={() => setFailedUrl(imageUrl)}
          recyclingKey={imageUrl}
          source={{ uri: imageUrl }}
          style={{ width: glyphSize, height: glyphSize }}
        />
      ) : (
        <ImageIcon color={colors.muted} size={glyphSize} strokeWidth={2} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.navyMist,
  },
})
