// Profile-local navigation links contain identifiers only. The host owns the actual chats.
import { useMemo } from 'react'
import { activateCyclableTab } from '@/lib/workspace/tabs/ipc-tab-switch'
import { isTabOwnedByThisWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { ConversationScope } from './conversation-navigation'
import { showConversation, useConversationView } from './conversation-navigation'
import { openAiVaultSessionLazily } from '@/lib/agent-session/open/open-ai-vault-session-lazily'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'

export type ConversationLink = {
  hostId: ExecutionHostId
  id: string
  sessionId: string
  projectKey: string
  botKey?: string
  home?: boolean
}
const empty: ConversationLink[] = []
const useIndex = create<{ profiles: Map<string, ConversationLink[]> }>(() => ({
  profiles: new Map()
}))
function links(profile: string) {
  const known = useIndex.getState().profiles.get(profile)
  if (known) {
    return known
  }
  try {
    const stored = JSON.parse(localStorage.getItem(`orca:conversation-links:${profile}`) ?? '[]')
    return Array.isArray(stored)
      ? stored.filter(
          (v): v is ConversationLink =>
            v &&
            typeof v.sessionId === 'string' &&
            typeof v.id === 'string' &&
            typeof v.hostId === 'string' &&
            typeof v.projectKey === 'string'
        )
      : empty
  } catch {
    return empty
  }
}
export function linkedToBot(botKey: string, id: string, hostId: ExecutionHostId | undefined) {
  return links(useAppStore.getState().activeOrcaProfileId ?? '').some(
    (link) => link.botKey === botKey && link.id === id && link.hostId === (hostId ?? 'local')
  )
}
export function useLinks() {
  const profile = useAppStoreKey('activeOrcaProfileId') ?? ''
  const rows = useIndex((state) => state.profiles.get(profile))
  return useMemo(() => rows ?? links(profile), [profile, rows])
}
export function rememberConversation(link: ConversationLink) {
  const profile = useAppStore.getState().activeOrcaProfileId ?? ''
  const rows = [
    link,
    ...links(profile).filter(
      (v) =>
        !(
          v.projectKey === link.projectKey &&
          ((v.sessionId === link.sessionId && v.id === link.id) || (link.home && v.home))
        )
    )
  ]
  useIndex.setState((state) => ({ profiles: new Map(state.profiles).set(profile, rows) }))
  if (profile) {
    try {
      localStorage.setItem(`orca:conversation-links:${profile}`, JSON.stringify(rows))
    } catch {
      /* Keep window-local links if storage is unavailable. */
    }
  }
}
export function openWorkspace(id: string, hostId: ExecutionHostId, providesInitialSurface = false) {
  const result = activateAndRevealWorkspaceWithOutcome(id, {
    executionHostId: hostId,
    providesInitialSurface,
    revealInSidebar: false,
    clearSidebarFilters: false
  })
  return 'opened' in result
}
export async function openConversation(
  scope: ConversationScope,
  id: string,
  hostId: ExecutionHostId,
  sessionId?: string,
  openWorker?: () => void | boolean | Promise<boolean>
): Promise<boolean> {
  const initial = useConversationView.getState()
  const current = () => initial === useConversationView.getState()
  const stateBefore = useAppStore.getState()
  const tab =
    sessionId &&
    stateBefore.unifiedTabsByWorktree[id]?.find(
      (item) =>
        item.contentType === 'agent-session' &&
        item.entityId === sessionId &&
        (item.executionHostId ?? 'local') === hostId
    )
  if (
    tab &&
    isTabOwnedByThisWindow(id, tab.id, hostId) &&
    stateBefore.activeWorktreeId === id &&
    (stateBefore.activeWorkspaceExecutionHostId ?? 'local') === hostId
  ) {
    activateCyclableTab(stateBefore, { type: 'agent-session', id: tab.entityId, tabId: tab.id })
    showConversation(scope, { id, hostId })
    return true
  }
  const opened = sessionId
    ? await openAiVaultSessionLazily(
        { structuredSession: { workspaceId: id, sessionId }, executionHostId: hostId },
        { current, retry: () => openConversation(scope, id, hostId, sessionId) }
      )
    : openWorker
      ? !!(await openWorker())
      : openWorkspace(id, hostId)
  const state = useAppStore.getState()
  if (
    opened &&
    state.activeWorktreeId === id &&
    (!state.activeWorkspaceExecutionHostId || state.activeWorkspaceExecutionHostId === hostId) &&
    (current() || !useConversationView.getState().scope)
  ) {
    showConversation(scope, { id, hostId })
  }
  return opened
}
