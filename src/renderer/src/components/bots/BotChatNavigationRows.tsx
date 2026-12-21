// Keep chat folds and workspace-only rows together as the active workspace changes.
import { useConversationView } from '../conversations/conversation-navigation'
import { Fragment, useState } from 'react'
import { AttachedWorktreeCards } from '@/components/sidebar/AttachedWorktreeCards'
import { createWorkspaceOriginChatResolver } from '../../../../shared/bots/bot-sidebar-chat-groups'
import { getWorktreeHostIdentity } from '../../../../shared/worktree/host-qualified-identity'
import type { Worktree } from '../../../../shared/worktree/types'
import { useBotHomeFrontTab } from './use-bot-sidebar-older-chats'
import type { BotChatSearchHit } from '../../../../shared/bots/bot-chat-tree-view'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTree } from './use-bot-chat-tree'
import type { useBotSidebarEntryWorkspaces } from './use-bot-sidebar-entry-workspaces'
import { useBotNavigation } from './bot-navigation'
import { BotChatTreeGroup } from './BotChatTreeGroup'

export function BotChatNavigationRows({
  bot,
  workspaceId,
  linked,
  tree,
  chatHits,
  hidePerson,
  searching
}: {
  bot: Bot
  workspaceId?: string
  linked?: ReturnType<typeof useBotSidebarEntryWorkspaces>
  tree: BotChatTree
  chatHits: readonly BotChatSearchHit[]
  hidePerson: boolean
  searching: boolean
}): React.JSX.Element {
  const navigation = useBotNavigation()
  const chats = tree.chats
  const front = useBotHomeFrontTab(bot.folderWorkspaceId)
  // The navigator shows work immediately. An explicit fold stays in effect across workspace switches.
  const [workers, setWorkers] = useState<ReadonlyMap<string, { open: boolean; limit: number }>>(
    () => new Map()
  )
  const fold = (chatId: string, open: boolean, limit: number): void =>
    setWorkers((current) => new Map(current).set(chatId, { open, limit }))
  const draft = useConversationView((view) => view.draft)
  const currentChat =
    !draft && (!navigation || navigation.workspaceId === navigation.homeId)
      ? chats.find(
          (chat) =>
            front && (chat.chatId === front.entityId || chat.liveSessionId === front.entityId)
        )
      : undefined
  // Keep workspace-only rows reachable even before a dispatch exists or after it has aged out.
  const extras = new Map<string, Worktree[]>()
  if (linked?.workspaces.length) {
    const origin = createWorkspaceOriginChatResolver(
      chats,
      linked.ordered,
      tree.workspaceChats,
      tree.workspaceChatsByHost,
      bot.hostId
    )
    const byId = new Map(chats.map((chat) => [chat.chatId, chat]))
    const home = chats.find((chat) => chat.origin === 'home' && !chat.closed)
    for (const row of linked.workspaces) {
      const id = origin(row)
      const parent = (id && byId.get(id)) || home
      const represented =
        parent &&
        [...parent.running, ...parent.finished].some(
          (worker) =>
            worker.worktreeId === row.id &&
            (!worker.hostId || worker.hostId === 'local' ? bot.hostId : worker.hostId) ===
              (row.hostId ?? 'local')
        )
      if (
        represented &&
        !linked.lineageChildrenByParentIdentity.has(getWorktreeHostIdentity(row))
      ) {
        continue
      }
      const key = parent?.chatId ?? ''
      const group = extras.get(key) ?? []
      group.push(row)
      extras.set(key, group)
    }
  }
  const workspaceRows = (id: string): React.ReactNode => {
    const roots = extras.get(id)
    return roots && linked ? (
      <div className="ml-6 flex flex-col gap-1">
        <AttachedWorktreeCards
          roots={roots}
          lineageChildrenByParentIdentity={linked.lineageChildrenByParentIdentity}
          compactLine
          lineOwnerHostId={bot.hostId}
        />
      </div>
    ) : null
  }
  return (
    <>
      {workspaceRows('')}
      {chatHits.map(({ chat }) => (
        <Fragment key={chat.chatId}>
          <BotChatTreeGroup
            current={currentChat?.chatId === chat.chatId}
            bot={bot}
            workspaceId={workspaceId}
            chat={chat}
            hidePerson={hidePerson}
            unfolded={searching ? null : (workers.get(chat.chatId)?.open ?? !!navigation)}
            limit={workers.get(chat.chatId)?.limit}
            onFold={(open, limit) => fold(chat.chatId, open, limit)}
            loadMore={tree.loadMore}
          />
          {workers.get(chat.chatId)?.open !== false ? workspaceRows(chat.chatId) : null}
        </Fragment>
      ))}
    </>
  )
}
