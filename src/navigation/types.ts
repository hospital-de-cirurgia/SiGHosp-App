export type AuthStack = {
  Login: undefined
  ForgotPassword: undefined
  ResetPassword: { token?: string; email?: string }
}

export type EvaluationParams = { id?: number; pick?: boolean; formId?: number }

export type HomeStack = {
  HomeMain: undefined
  EvaluationEditor: EvaluationParams
}

export type FormsStack = {
  FormsList: undefined
  FormEditor: { id?: number }
  EvaluationEditor: EvaluationParams
}

export type EvaluationsStack = {
  /** `lens` filtra Avaliações. A aba Rascunhos é só rascunho. */
  EvaluationsList: undefined | { slice?: 'draft'; lens?: 'all' | 'confirmed' | 'starred'; entry?: { period: 'today' | 'all'; key: number } }
  EvaluationEditor: EvaluationParams
}

export type ModulesStack = {
  ModulesMain: undefined
  Profile: undefined
}

export type DashboardsStack = {
  DashboardsHome: undefined
  Dashboard: { id: number; name?: string; direct?: boolean }
}

type EvaluationsTab = undefined | { screen: keyof EvaluationsStack; params?: EvaluationsStack[keyof EvaluationsStack] }

/** Avaliações = salvas; Rascunhos = rascunhos. */
export type TabParam = {
  Inicio: undefined | { screen: keyof HomeStack; params?: HomeStack[keyof HomeStack] }
  Avaliacoes: EvaluationsTab
  Rascunhos: EvaluationsTab
  Formularios: undefined | { screen: keyof FormsStack; params?: FormsStack[keyof FormsStack] }
}
