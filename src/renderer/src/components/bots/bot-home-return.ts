// Top-bar Home toggles back to the exact workspace and split tab used before the detour.
import type { ChatProject } from '../conversations/projects'
import {
  linkedToBot,
  openConversation,
  type ConversationLink
} from '../conversations/conversation-links'
import {
  showConversation,
  browseProject,
  useConversationView
} from '../conversations/conversation-navigation'
import { openBotHomeTab } from '@/lib/bot-home-open'
import { useAppStore } from '@/store'
import { readRuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { botRefKey } from '@/lib/bot-hosts'
import { readBots } from '@/lib/bot-catalog-snapshot'
import { activateCyclableTab } from '@/lib/workspace/tabs/ipc-tab-switch'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { isTabOwnedByThisWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { isWorktreeHostDisconnected } from '@/lib/workspace/ownership/worktree-host-disconnected'
import { toVisibleTabType } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { isBotHomeTab } from '../../../../shared/bots/bot-home-tab'
import { navigationOwner, type BotNavigation } from './bot-navigation'
import { openWorkspaceHomeChatRow } from './workspace-agent-target'

type ReturnPoint = Pick<BotNavigation, 'workspaceId' | 'hostId'> & { tabId: string }
const previous = new Map<string, ReturnPoint>()

export function toggleBotHome(navigation: BotNavigation, activateHome?: () => void): void {
  const { bot, homeId, workspaceId, hostId } = navigation
  const state = useAppStore.getState()
  if (
    state.activeWorktreeId !== workspaceId ||
    (state.activeWorkspaceExecutionHostId ?? undefined) !== hostId
  ) {
    return
  }
  const key = JSON.stringify([state.activeOrcaProfileId, botRefKey(bot), homeId])
  const current = selectFrontTab(state)
  if (workspaceId !== homeId || !current || !isBotHomeTab(current, bot)) {
    if (current) {
      previous.set(key, { workspaceId, hostId, tabId: current.id })
    } else {
      previous.delete(key)
    }
    if (activateHome) {
      activateHome()
    } else if (bot.chatSessionId) {
      void openWorkspaceHomeChatRow(bot, bot.chatSessionId, homeId)
    } else {
      void openBotHomeTab(bot)
    }
    return
  }
  const target = previous.get(key)
  if (!target) {
    activateHome?.()
    return
  }
  previous.delete(key)
  restorePoint(target, workspaceId, navigation)
}
export function toggleProjectHome(project: ChatProject, home?: ConversationLink): void {
  const state = useAppStore.getState()
  const workspaceId = state.activeWorktreeId
  if (useConversationView.getState().draft) {
    if (home) {
      void openConversation(
        { kind: 'project', key: project.key },
        home.id,
        home.hostId,
        home.sessionId
      )
    } else {
      browseProject(project, true)
    }
    return
  }
  if (!workspaceId || state.activeView !== 'terminal') {
    return
  }
  const key = JSON.stringify([state.activeOrcaProfileId, project.key])
  const current = selectFrontTab(state)
  if (
    home &&
    home.id === workspaceId &&
    current?.contentType === 'agent-session' &&
    current.entityId === home.sessionId
  ) {
    const point = previous.get(key)
    previous.delete(key)
    if (point) {
      restorePoint(point, workspaceId, undefined, project)
    }
    return
  }
  if (current) {
    previous.set(key, { tabId: current.id, workspaceId, hostId: project.hostId })
  } else {
    previous.delete(key)
  }
  if (!home) {
    browseProject(project, true)
    return
  }
  void openConversation({ kind: 'project', key: project.key }, home.id, home.hostId, home.sessionId)
}
function restorePoint(
  target: ReturnPoint,
  workspaceId: string,
  navigation?: BotNavigation,
  project?: ChatProject
): boolean {
  const state = useAppStore.getState()
  const tab = state.unifiedTabsByWorktree[target.workspaceId]?.find(
    (item) => item.id === target.tabId
  )
  const statuses = readRuntimeStatuses()
  const owner =
    navigation && navigationOwner(state, statuses, readBots(), target.workspaceId, target.hostId)
  const row = state.getKnownWorktreeById(target.workspaceId, target.hostId)
  const linked =
    navigation &&
    row &&
    !row.isArchived &&
    linkedToBot(botRefKey(navigation.bot), target.workspaceId, target.hostId)
  if (
    project &&
    (!row ||
      row.isArchived ||
      (project.folder ? row.id !== project.folder.id : row.repoId !== project.repo?.id))
  ) {
    return false
  }
  if (
    !tab ||
    (navigation && !linked && (!owner || botRefKey(owner) !== botRefKey(navigation.bot))) ||
    (tab.executionHostId && target.hostId && tab.executionHostId !== target.hostId) ||
    !isTabOwnedByThisWindow(target.workspaceId, tab.id, target.hostId) ||
    isWorktreeHostDisconnected(state, statuses, target.workspaceId)
  ) {
    return false
  }
  if (
    target.workspaceId !== workspaceId ||
    state.activeView !== 'terminal' ||
    (state.activeWorkspaceExecutionHostId ?? 'local') !== (target.hostId ?? 'local')
  ) {
    const result = activateAndRevealWorkspaceWithOutcome(target.workspaceId, {
      executionHostId: target.hostId,
      providesInitialSurface: true,
      clearSidebarFilters: false,
      revealInSidebar: false
    })
    if (!('opened' in result)) {
      return false
    }
  }
  const active = useAppStore.getState()
  if (
    active.activeWorktreeId === target.workspaceId &&
    (active.activeWorkspaceExecutionHostId ?? 'local') === (target.hostId ?? 'local')
  ) {
    if (navigation) {
      showConversation(
        { kind: 'bot', key: botRefKey(navigation.bot) },
        { id: target.workspaceId, hostId: target.hostId ?? 'local' }
      )
    }
    if (project) {
      showConversation(
        { kind: 'project', key: project.key },
        { id: target.workspaceId, hostId: project.hostId }
      )
    }
    activateCyclableTab(active, {
      type: toVisibleTabType(tab.contentType),
      id: tab.entityId,
      tabId: tab.id
    })
    return true
  }
  return false
}
