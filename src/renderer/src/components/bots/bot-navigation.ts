// The Bot navigator follows the owner across its Home and worker workspaces.
import { useConversationView } from '../conversations/conversation-navigation'
import { botRefKey } from '@/lib/bot-hosts'
import { createContext, useContext, useMemo } from 'react'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { useAppStoreWithHostStatusesWhen } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import type { Bot } from '../../../../shared/bot-types'
import { createBotOwnerMatcher, isBotHome } from '../../../../shared/bots/bot-homes'
import { resolveWorkspaceAgent } from '../../../../shared/bots/workspace-agent-resolution'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { selectFolderAncestors } from './use-worktree-bot'
import { selectBotStoreInstallationId } from './use-bot-worker-statuses'

export type BotNavigation = {
  bot: Bot
  homeId: string
  workspaceId: string
  hostId?: ExecutionHostId
}

export const BotNavigationContext = createContext<BotNavigation | null>(null)
export const useBotNavigation = (): BotNavigation | null => useContext(BotNavigationContext)

export function navigationOwner(
  state: AppState,
  statuses: RuntimeStatuses,
  bots: readonly Bot[],
  workspaceId: string,
  hostId?: ExecutionHostId
): Bot | null {
  const home = resolveWorkspaceAgent(bots, workspaceId, hostId)
  if (home) {
    return home.agent
  }
  const row = selectKnownWorktreeById(state, workspaceId, hostId)
  if (!row || row.isArchived || row.botOwner?.released) {
    return null
  }
  // A handed-over workspace may have a different owner than its original parent.
  if (row.botOwner) {
    const candidates = bots.filter((bot) => bot.id === row.botOwner?.botId)
    return (
      createBotOwnerMatcher(
        candidates.map((bot) => ({
          bot,
          botId: bot.id,
          hostId: bot.hostId,
          installationId: selectBotStoreInstallationId(state, statuses, bot.hostId)
        }))
      )(row)?.bot ?? null
    )
  }
  for (const folder of selectFolderAncestors(state, statuses, row)) {
    const bot = bots.find((candidate) => isBotHome(folder, candidate))
    if (bot) {
      return bot
    }
  }
  return null
}

export function useActiveBotNavigation(visible: boolean): BotNavigation | null {
  const workspaceId = useAppStoreKey('activeWorktreeId')
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId') ?? undefined
  const enabled = useBotsEnabled()
  const scope = useConversationView((view) => view.scope)
  const bots = useBots(visible && enabled && (!!workspaceId || scope?.kind === 'bot'))
  const owner = useAppStoreWithHostStatusesWhen(
    visible && enabled && bots.length > 0 && !!workspaceId,
    (state, statuses) =>
      workspaceId ? navigationOwner(state, statuses, bots, workspaceId, hostId) : null,
    null
  )
  const bot = scope
    ? scope.kind === 'bot'
      ? bots.find((item) => botRefKey(item) === scope.key)
      : null
    : owner
  return useMemo(() => {
    if (!bot) {
      return null
    }
    const homeId =
      (workspaceId ? resolveWorkspaceAgent([bot], workspaceId, hostId)?.workspaceId : undefined) ??
      folderWorkspaceKey(bot.folderWorkspaceId)
    return { bot, workspaceId: workspaceId ?? homeId, homeId, hostId }
  }, [bot, workspaceId, hostId])
}
