// Fixed project Home and a one-click return to the parent of an active Bot branch.
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { House } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { Button } from '../ui/button'
import { toggleProjectHome } from '../bots/bot-home-return'
import type { BotNavigation } from '../bots/bot-navigation'
import { useBotOwnChatTree } from '../bots/use-bot-chat-tree'
import { openWorkspaceChatRow } from '../bots/bot-session-open'
import { createWorkspaceOriginChatResolver } from '../../../../shared/bots/bot-sidebar-chat-groups'
import { useLinks } from './conversation-links'
import { branchName, type ChatProject } from './projects'
import type { Bot } from '../../../../shared/bot-types'
import { openBotHomeTab } from '@/lib/bot-home-open'
import {
  clearConversationView,
  useConversationView,
  useFrontTab,
  type Draft
} from './conversation-navigation'
import { getIndexedAllWorktrees } from '@/store/slices/worktrees/listing/worktree-catalog-index'

export function DraftTitle({
  draft,
  project,
  bot,
  title
}: {
  draft: Draft
  project?: ChatProject
  bot?: Bot
  title: string
}) {
  const t = useTranslate()
  if (draft.home) {
    return (
      <Button
        variant="ghost"
        size="xs"
        className="titlebar-no-drag"
        onClick={clearConversationView}
      >
        {title}
      </Button>
    )
  }
  const open = async () => {
    if (bot && (await openBotHomeTab(bot)) && useConversationView.getState().draft === draft) {
      clearConversationView()
    }
  }
  return (
    <div className="flex items-center gap-2">
      {project ? (
        <ProjectHome project={project} />
      ) : bot ? (
        <Button variant="ghost" size="xs" className="titlebar-no-drag" onClick={() => void open()}>
          {t('bots.chats.home', 'Home Chat')}
        </Button>
      ) : null}
      <span>{title}</span>
    </div>
  )
}
export function ProjectHome({ project }: { project: ChatProject }) {
  const t = useTranslate()
  const home = useLinks().find(
    (link) => link.projectKey === project.key && link.hostId === project.hostId && link.home
  )
  return (
    <Button
      variant="ghost"
      size="xs"
      className="titlebar-no-drag my-auto ml-tab-strip-inset h-pill min-w-0 max-w-28"
      onClick={() => toggleProjectHome(project, home)}
    >
      <House className="size-3.5" />
      <span className="truncate">{t('bots.chats.home', 'Home Chat')}</span>
    </Button>
  )
}

export function BranchTitle({ navigation }: { navigation: BotNavigation }) {
  const { bot, homeId, workspaceId, hostId } = navigation
  const tree = useBotOwnChatTree(bot)
  const front = useFrontTab()
  const row = useAppStoreFields(['worktreesByRepo'], (s) =>
    getIndexedAllWorktrees(s.worktreesByRepo).find(
      (item) => item.id === workspaceId && (item.hostId ?? 'local') === (hostId ?? 'local')
    )
  )
  if (!row) {
    return null
  }
  const origin = createWorkspaceOriginChatResolver(
    tree.chats,
    [row],
    tree.workspaceChats,
    tree.workspaceChatsByHost,
    bot.hostId
  )(row)
  const related = tree.chats
    .map((chat) => ({
      chat,
      workers: [...chat.running, ...chat.finished].filter(
        (worker) =>
          worker.worktreeId === workspaceId &&
          (!worker.hostId || worker.hostId === 'local' ? bot.hostId : worker.hostId) ===
            (hostId ?? 'local')
      )
    }))
    .filter((item) => item.workers.length)
  const parent =
    related.find((item) =>
      item.workers.some(
        (worker) => worker.paneKey && chatPaneKeySessionId(worker.paneKey) === front?.entityId
      )
    )?.chat ??
    tree.chats.find((chat) => chat.chatId === origin) ??
    (related.length === 1 ? related[0].chat : undefined)
  return (
    <div className="titlebar-no-drag mx-2 flex min-w-0 max-w-[45%] items-center gap-1 self-center text-xs text-muted-foreground">
      {parent && (
        <>
          <button
            type="button"
            className="truncate hover:text-foreground"
            onClick={() => {
              clearConversationView()
              openWorkspaceChatRow(bot, parent, homeId)
            }}
          >
            {parent.title}
          </button>
          <span>/</span>
        </>
      )}
      <span className="truncate">{branchName(row.branch) || row.displayName}</span>
    </div>
  )
}
