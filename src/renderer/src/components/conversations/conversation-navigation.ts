// Window-local browsing state, independent of the workspace running the selected session.
import { create } from 'zustand'
import { useEffect } from 'react'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreFieldsWhen, useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import type { ChatProject } from './projects'
import { botRefKey } from '@/lib/bot-hosts'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

type Anchor = { id: string; hostId: ExecutionHostId }
export type ConversationScope =
  | { kind: 'recent'; key: 'recent' }
  | { kind: 'project'; key: string }
  | { kind: 'bot'; key: string }
let draftId = 0
export type Draft = {
  serial: number
  projectKey?: string
  botKey?: string
  workspaceId?: string
  resumeRecent?: boolean
  tools?: { tabId?: string }
  anchor: string
  home?: boolean
}
type View = {
  scope: ConversationScope | null
  draft: Draft | null
  target: Anchor | null
  manage: boolean
}
const initial: View = { scope: null, draft: null, target: null, manage: false }
export const useConversationView = create<View>(() => initial)
export function clearConversationView(): void {
  useConversationView.setState(initial)
}
export const recentScope = { kind: 'recent', key: 'recent' } as const

export function workspaceAnchor(): string {
  const { activeWorktreeId, activeWorkspaceExecutionHostId } = useAppStore.getState()
  return JSON.stringify([activeWorktreeId, activeWorkspaceExecutionHostId])
}
function startDraft(scope: ConversationScope, options: Partial<Draft>) {
  appStoreActions.setActiveView('terminal')
  appStoreActions.setRightSidebarOpen(false)
  useConversationView.setState({
    scope,
    target: null,
    manage: false,
    draft: { serial: ++draftId, anchor: workspaceAnchor(), ...options }
  })
}
export function browseRecent(resumeRecent = false): void {
  startDraft(recentScope, { resumeRecent })
}
export function browseProject(project: ChatProject, home = false): void {
  startDraft({ kind: 'project', key: project.key }, { projectKey: project.key, home })
}
export function newBotDraft(bot: Bot): void {
  const key = botRefKey(bot)
  startDraft({ kind: 'bot', key }, { botKey: key })
}

// A branch selects a directory for the draft without activating its last tab.
export function selectBranch(scope: ConversationScope, project: ChatProject, workspaceId: string) {
  const { draft, scope: current } = useConversationView.getState()
  const same = current?.kind === scope.kind && current.key === scope.key
  if (draft && same && !draft.home) {
    updateEnvironment(project.key, workspaceId)
  } else {
    startDraft(scope, { projectKey: project.key, workspaceId })
  }
}
export function updateEnvironment(projectKey?: string, workspaceId?: string) {
  const { draft, scope } = useConversationView.getState()
  if (!draft) {
    return
  }
  appStoreActions.setRightSidebarOpen(false)
  useConversationView.setState({
    scope:
      scope?.kind === 'project'
        ? projectKey
          ? { kind: 'project', key: projectKey }
          : recentScope
        : scope,
    draft: { ...draft, projectKey, workspaceId, tools: undefined, resumeRecent: false }
  })
}
export function showConversation(scope: ConversationScope, target: Anchor): void {
  useConversationView.setState({ scope, target, draft: null, manage: false })
}
export function useFrontTab(enabled = true) {
  return useAppStoreFieldsWhen(
    enabled,
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    selectFrontTab,
    null
  )
}
export function useConversationRoute() {
  const view = useConversationView()
  const id = useAppStoreKey('activeWorktreeId')
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const profile = useAppStoreKey('activeOrcaProfileId')
  const active = useAppStoreKey('activeView')
  const tabId = useFrontTab(!!view.draft?.tools)?.id
  useEffect(() => () => clearConversationView(), [profile])
  useEffect(() => {
    if (useConversationView.getState() !== view) {
      return
    }
    if (
      view.draft &&
      (active !== 'terminal' || view.draft.anchor !== JSON.stringify([id, hostId]))
    ) {
      clearConversationView()
    } else if (view.draft?.tools && tabId && tabId !== view.draft.tools.tabId && view.scope && id) {
      // A file or diff opened from the inspector takes over the center.
      showConversation(view.scope, { id, hostId: hostId ?? 'local' })
    } else if (
      view.target &&
      (view.target.id !== id || (hostId && view.target.hostId !== hostId))
    ) {
      clearConversationView()
    }
  }, [view, id, hostId, active, tabId])
  return view
}
