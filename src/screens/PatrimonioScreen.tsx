import { ScrollView, StyleSheet, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MODULE_PATRIMONIO } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { AppChromeBody } from '../components/AppChrome'
import { ModuleHeader } from '../components/HomeHeader'
import { EmptyState } from '../components/ui'
import { moduleLook } from '../modules/catalog'
import { colors } from '../theme'

const look = moduleLook(MODULE_PATRIMONIO)

export function PatrimonioScreen() {
  const { leaveModule } = useAuth()
  const insets = useSafeAreaInsets()

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <ModuleHeader
        title="Patrimônio"
        detail={look.blurb}
        onSwitchModule={() => void leaveModule()}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <AppChromeBody>
          <EmptyState icon={look.Icon} message="Cadastro de bens em preparação" />
        </AppChromeBody>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
})
