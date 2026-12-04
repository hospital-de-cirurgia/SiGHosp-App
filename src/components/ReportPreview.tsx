export type ReportPreviewProps = {
  source: { uri: string; headers: Record<string, string>; cache: false }
  title: string
  period: string
  onClose: () => void
}

// Android supplies the embedded viewer; other platforms keep their export flow.
export function ReportPreview(_props: ReportPreviewProps) { return null }
