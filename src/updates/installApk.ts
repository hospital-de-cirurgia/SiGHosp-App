import { Platform } from 'react-native'
import * as Application from 'expo-application'
import * as FileSystem from 'expo-file-system/legacy'
import * as IntentLauncher from 'expo-intent-launcher'

const APK_NAME = 'sighosp-update.apk'

/** Permite que o instalador do Android leia o arquivo baixado. */
const GRANT_READ = 1

export async function downloadApk(url: string, onProgress: (ratio: number | null) => void): Promise<string> {
  const directory = FileSystem.cacheDirectory
  if (!directory) throw new Error('Não foi possível preparar o download.')
  const destination = `${directory}${APK_NAME}`
  const task = FileSystem.createDownloadResumable(url, destination, {}, (event) => {
    const total = event.totalBytesExpectedToWrite
    onProgress(total > 0 ? event.totalBytesWritten / total : null)
  })
  const result = await task.downloadAsync()
  if (!result?.uri) throw new Error('Não foi possível baixar a atualização.')
  return result.uri
}

/** Abre o instalador do Android. Se a permissão ainda não foi dada, abre o ajuste do sistema. */
export async function installApk(fileUri: string): Promise<'installer' | 'permission'> {
  if (Platform.OS !== 'android') throw new Error('A instalação direta está disponível no Android.')
  const contentUri = await FileSystem.getContentUriAsync(fileUri)
  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: GRANT_READ,
      type: 'application/vnd.android.package-archive',
    })
    return 'installer'
  } catch (error) {
    const packageName = Application.applicationId
    if (!packageName) throw error
    await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
      data: `package:${packageName}`,
    })
    return 'permission'
  }
}
