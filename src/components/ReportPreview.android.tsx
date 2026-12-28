import { useState } from 'react'
import { ActivityIndicator, Modal, UIManager, Pressable, StyleSheet, Text, View } from 'react-native'
import { ArrowLeft, FileText, Share2, ScanLine } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Sharing from 'expo-sharing'
import { colors, font, typography } from '../theme'
import { PrimaryButton } from './ui'
import type { ReportPreviewProps } from './ReportPreview'

export function ReportPreview({ source, title, period, orientation = 'landscape', onClose }: ReportPreviewProps) {
  const insets = useSafeAreaInsets()
  const [Viewer] = useState(() => {
    try {
      if (!UIManager.getViewManagerConfig('RNPDFPdfView')) return null
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- o viewer nativo só carrega se o módulo existir
      return (require('react-native-pdf') as typeof import('react-native-pdf')).default
    } catch { return null }
  })
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [path, setPath] = useState('')
  const [error, setError] = useState('')
  const [sharing, setSharing] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [shareError, setShareError] = useState('')

  async function share() {
    if (!path || sharing) return
    setSharing(true)
    setShareError('')
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error()
      await Sharing.shareAsync(path.startsWith('file://') ? path : `file://${path}`, {
        mimeType: 'application/pdf', dialogTitle: title,
      })
    } catch { setShareError('Não foi possível compartilhar. Tente novamente.') }
    finally { setSharing(false) }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar ao dashboard" onPress={onClose} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
            <ArrowLeft color={colors.navy} size={22} />
          </Pressable>
          <View style={styles.heading}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{period}</Text>
          </View>
        </View>
        <View style={styles.documentBar}>
          <View style={styles.format}><FileText size={15} color={colors.navy} /><Text style={styles.formatText}>PDF</Text><View style={styles.separator} /><Text style={styles.documentMeta}>{orientation === 'portrait' ? 'Retrato' : 'Paisagem'}</Text></View>
          <View style={styles.zoomHint}><ScanLine size={15} color={colors.muted} /><Text style={styles.documentMeta}>Dois dedos para ampliar</Text></View>
        </View>
        <View style={styles.canvas}>
          {!Viewer || error ? (
            <View style={styles.message}>
              <View style={styles.messageIcon}><FileText size={32} color={colors.navy} /></View>
              <Text style={styles.messageTitle}>{Viewer ? 'Não foi possível abrir o relatório' : 'Atualize o aplicativo'}</Text>
              <Text style={styles.hint}>{Viewer ? error : 'Instale a nova versão do SIGHosp para visualizar o PDF aqui.'}</Text>
              {Viewer ? <PrimaryButton title="Tentar novamente" tone="soft" onPress={() => { setError(''); setPath(''); setPages(0); setPage(1); setAttempt(attempt + 1) }} /> : null}
            </View>
          ) : (
            <Viewer key={attempt} source={source} style={styles.pdf} fitPolicy={2} minScale={1} maxScale={5} spacing={16} trustAllCerts={false}
              renderActivityIndicator={() => <View style={styles.message}><ActivityIndicator color={colors.navy} /><Text style={styles.hint}>Preparando seu relatório…</Text></View>}
              onLoadComplete={(count, file) => { setPages(count); setPath(file) }}
              onPageChanged={(current) => setPage(current)}
              onError={() => { setPath(''); setError('Confira sua conexão e tente novamente.') }}
            />
          )}
        </View>
        <View style={styles.footer}>
          {shareError ? <Text accessibilityRole="alert" style={styles.error}>{shareError}</Text> : null}
          <View style={styles.footerRow}>
          <View style={styles.details}>
            <Text style={styles.pageLabel}>{pages ? 'Página' : 'Documento'}</Text>
            <Text accessibilityLabel={pages ? `Página ${page} de ${pages}` : 'Preparando prévia'} accessibilityLiveRegion="polite" style={styles.page}>{pages ? <>{page}<Text style={styles.pageTotal}> / {pages}</Text></> : 'Prévia'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !path || sharing, busy: sharing }} disabled={!path || sharing} onPress={() => void share()} style={({ pressed }) => [styles.share, (!path || sharing) && styles.disabled, pressed && styles.pressed]}>
            {sharing ? <ActivityIndicator color={colors.white} /> : <Share2 size={20} color={colors.white} />}
            <Text style={styles.shareText}>Compartilhar PDF</Text>
          </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1 }, title: { fontFamily: font.bold, fontSize: typography.pageTitle.fontSize, color: colors.ink, letterSpacing: -0.4 }, subtitle: { fontFamily: font.regular, fontSize: typography.secondary.fontSize, color: colors.muted, marginTop: 4 },
  documentBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: colors.surfaceRaised, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.lineSoft },
  format: { flexDirection: 'row', alignItems: 'center', gap: 7 }, formatText: { fontFamily: font.semibold, color: colors.navy, fontSize: typography.label.fontSize },
  separator: { height: 12, width: 1, backgroundColor: colors.line, marginHorizontal: 3 },
  documentMeta: { fontFamily: font.medium, fontSize: typography.meta.fontSize, color: colors.muted },
  zoomHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  canvas: { flex: 1, backgroundColor: colors.fill, paddingHorizontal: 16, paddingVertical: 12 }, pdf: { flex: 1, backgroundColor: colors.fill },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }, messageTitle: { fontFamily: font.bold, fontSize: typography.pageTitle.fontSize, color: colors.ink, textAlign: 'center' },
  messageIcon: { width: 72, height: 80, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  hint: { fontFamily: font.regular, fontSize: typography.meta.fontSize, color: colors.muted, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingVertical: 14, gap: 12, borderTopWidth: 1, borderTopColor: colors.line },
  footerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 },
  details: { minWidth: 64, gap: 2 }, pageLabel: { fontFamily: font.medium, fontSize: typography.meta.fontSize, color: colors.muted },
  page: { fontFamily: font.bold, fontSize: typography.pageTitle.fontSize, color: colors.ink, fontVariant: ['tabular-nums'] }, pageTotal: { fontFamily: font.regular, fontSize: typography.secondary.fontSize, color: colors.muted },
  share: { flexGrow: 1, flexBasis: 180, minHeight: 52, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 16, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, shareText: { fontFamily: font.semibold, fontSize: typography.body.fontSize, color: colors.white, flexShrink: 1 },
  disabled: { opacity: 0.45 }, pressed: { opacity: 0.75 }, error: { color: colors.danger, fontFamily: font.regular, textAlign: 'center' },
})
