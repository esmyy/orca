// A single, stable entry for each bot. Its conversations live in the right navigator.
import {
  clearConversationView,
  useConversationView
} from '../conversations/conversation-navigation'
import { appStoreActions } from '@/store/actions'
import { botRefKey } from '@/lib/bot-hosts'
import type React from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { BotSidebarDragFrame, type BotSidebarEntryDrag } from './BotSidebarDragFrame'
import { BotRow } from './BotRow'
import type { BotSidebarRowSelection } from './BotSidebarRow'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { useBotHostOffline } from '@/lib/bot-host-views'
import {
  getSidebarWorkspaceMarkerWindowKey,
  useWindowOwnershipIndex
} from '@/lib/workspace/ownership/window-ownership-index'
import { useBotsRevealSettle } from './bots-sidebar-reveal-context'
import { useBotNavigation } from './bot-navigation'

export const BOT_WORKSPACE_LINE_INDENT = 19

export function BotSidebarEntry({
  bot,
  home,
  isActive,
  onOpen,
  drag,
  rowRef,
  beginRename = false,
  onBeginRenameConsumed,
  selection
}: {
  bot: Bot
  home: FolderWorkspace
  isActive: boolean
  onOpen: () => void
  drag?: BotSidebarEntryDrag
  rowRef?: React.Ref<HTMLDivElement>
  beginRename?: boolean
  onBeginRenameConsumed?: () => void
  selection?: BotSidebarRowSelection
}): React.JSX.Element {
  // A disconnected server's row keeps its place in a drag but can't start one: nothing can save it.
  const offline = useBotHostOffline(bot.hostId)
  const homeKey = folderWorkspaceKey(home.id)
  const ownershipIndex = useWindowOwnershipIndex()
  const windowMarkerKey = getSidebarWorkspaceMarkerWindowKey(homeKey, bot.hostId, ownershipIndex)
  const frameDrag = drag && offline ? { ...drag, onPointerDown: ignorePointerDown } : drag
  const entryKey = botSidebarEntryKey(bot)
  useBotsRevealSettle(entryKey, true)
  const navigation = useBotNavigation()
  const scope = useConversationView((view) => view.scope)
  const ownsWorker =
    navigation &&
    navigation.workspaceId !== navigation.homeId &&
    navigation.bot.id === bot.id &&
    navigation.bot.hostId === bot.hostId
  return (
    <BotSidebarDragFrame id={entryKey} drag={frameDrag} rowRef={rowRef}>
      <BotRow
        bot={bot}
        home={home}
        isActive={
          scope ? scope.kind === 'bot' && scope.key === botRefKey(bot) : isActive || !!ownsWorker
        }
        onOpen={() => {
          appStoreActions.setRightSidebarOpen(false)
          clearConversationView()
          onOpen()
        }}
        windowMarkerKey={windowMarkerKey}
        dragHandle={drag !== undefined && !offline}
        beginRename={beginRename}
        onBeginRenameConsumed={onBeginRenameConsumed}
        selection={selection}
      />
    </BotSidebarDragFrame>
  )
}

function ignorePointerDown(): void {}
