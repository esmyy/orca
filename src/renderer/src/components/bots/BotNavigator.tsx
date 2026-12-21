// Persistent chat and branch list beside the active workspace's optional tool panel.
import {
  browseProject,
  browseRecent,
  newBotDraft,
  useConversationView
} from '../conversations/conversation-navigation'
import type { ChatProject } from '../conversations/projects'
import { useRecentConversations } from '../conversations/RecentConversations'
import { WorkspaceList } from '../conversations/WorkspaceList'
import { useMemo, useState, type ReactNode } from 'react'
import { useBotHomeWorkspaces } from '@/lib/bot-catalog'
import { isPersonWorkspaceKey } from '../../../../shared/workspace/identity/person-workspace-key'
import { isBotHome } from '../../../../shared/bots/bot-homes'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { useBotSidebarEntryWorkspaces } from './use-bot-sidebar-entry-workspaces'
import { MessagesSquare, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHostOffline } from '@/lib/bot-host-views'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useRightSidebarPanelWidth } from '../right-sidebar/layout/use-right-sidebar-panel-width'
import { RIGHT_SIDEBAR_MIN_WIDTH } from '../right-sidebar/layout/right-sidebar-width'
import { BotChatsTab } from './BotChatsPanel'
import type { BotNavigation } from './bot-navigation'
import { useBotNewChatLaunch } from './use-bot-new-chat-launch'

const NO_GROUPS = [] as const

function LinkedChats({
  navigation,
  home
}: {
  navigation: BotNavigation
  home: FolderWorkspace
}): React.JSX.Element {
  const linked = useBotSidebarEntryWorkspaces(navigation.bot, home)
  return (
    <Views branches={<WorkspaceList branches bot={navigation.bot} linked={linked.ordered} />}>
      <BotChatsTab bot={navigation.bot} workspaceId={navigation.homeId} linked={linked} />
    </Views>
  )
}

function Views({ branches, children }: { branches: ReactNode; children: ReactNode }) {
  const t = useTranslate()
  const [byBranch, setByBranch] = useState(false)
  return (
    <>
      <div className="mx-2 mt-2 flex shrink-0 gap-1 rounded-lg bg-muted p-0.5">
        {[t('bots.chats.title', 'Chats'), t('conversation.branches', 'Branches')].map(
          (text, index) => (
            <Button
              key={text}
              size="sm"
              variant={byBranch === (index === 1) ? 'secondary' : 'ghost'}
              className="h-6 flex-1 text-xs aria-pressed:bg-background"
              aria-pressed={byBranch === (index === 1)}
              onClick={() => setByBranch(index === 1)}
            >
              {text}
            </Button>
          )
        )}
      </div>
      <div className={byBranch ? 'hidden' : 'contents'}>{children}</div>
      <div className={byBranch ? 'contents' : 'hidden'}>{branches}</div>
    </>
  )
}
export default function BotNavigator({
  navigation,
  project,
  recent
}: {
  recent?: boolean
  navigation: BotNavigation | null
  project?: ChatProject | null
}) {
  if (recent) {
    return <RecentPanel />
  }
  if (navigation) {
    return <BotPanel navigation={navigation} />
  }
  if (!project) {
    return null
  }
  return (
    <Panel title={project.name} onNew={() => browseProject(project)}>
      <Views branches={<WorkspaceList branches project={project} />}>
        <WorkspaceList branches={false} project={project} />
      </Views>
    </Panel>
  )
}
// Resume the latest conversation even when the list is collapsed into a popover.
function RecentPanel() {
  const t = useTranslate()
  const list = useRecentConversations()
  return (
    <Panel title={t('conversation.recent', 'Recent chats')} onNew={() => browseRecent()}>
      {list}
    </Panel>
  )
}
function BotPanel({ navigation }: { navigation: BotNavigation }): React.JSX.Element {
  const { bot, homeId } = navigation
  const bots = useMemo(() => [bot], [bot])
  const home = useBotHomeWorkspaces(bots, NO_GROUPS).find((folder) => isBotHome(folder, bot))
  const offline = useBotHostOffline(bot.hostId)
  const { startSideChat } = useBotNewChatLaunch(bot, homeId)
  const owned = !bot.shareViewer && !isPersonWorkspaceKey(homeId)
  return (
    <Panel
      title={bot.name}
      disabled={offline || bot.paused}
      onNew={() => (owned ? newBotDraft(bot) : startSideChat(bot.agent))}
    >
      {home && owned ? (
        <LinkedChats navigation={navigation} home={home} />
      ) : (
        <BotChatsTab bot={bot} workspaceId={homeId} />
      )}
    </Panel>
  )
}

function Panel({
  title,
  onNew,
  disabled,
  children
}: {
  title: string
  onNew: () => void
  disabled?: boolean
  children: ReactNode
}) {
  const t = useTranslate()
  const draft = useConversationView((view) => view.draft)
  const toolsOpen = useAppStoreKey('rightSidebarOpen') && (!draft || draft.tools)
  const { maxWidth, renderedWidth } = useRightSidebarPanelWidth()
  const available = maxWidth - (toolsOpen ? renderedWidth : 0)
  const label = t('bots.chats.title', 'Chats')
  const newChat = t('bots.chats.untitled', 'New chat')
  const panel = (
    <>
      <div
        style={
          !toolsOpen && available >= RIGHT_SIDEBAR_MIN_WIDTH
            ? { paddingRight: 'max(0.625rem, var(--window-controls-width, 0px))' }
            : undefined
        }
        className="flex h-(--app-header-height) shrink-0 items-center gap-2 border-b border-sidebar-border px-2.5"
      >
        <MessagesSquare className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{title}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="titlebar-no-drag"
              aria-label={newChat}
              disabled={disabled}
              onClick={onNew}
            >
              <Plus className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{newChat}</TooltipContent>
        </Tooltip>
      </div>
      {children}
    </>
  )
  if (available < RIGHT_SIDEBAR_MIN_WIDTH) {
    return (
      <div className="flex w-9 shrink-0 justify-center border-l border-sidebar-border pt-10">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={label}>
              <MessagesSquare />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="left"
            align="start"
            className="flex h-[min(80vh,40rem)] flex-col overflow-hidden p-0"
            data-right-sidebar-panel=""
          >
            {panel}
          </PopoverContent>
        </Popover>
      </div>
    )
  }
  return (
    <aside
      aria-label={label}
      data-right-sidebar-panel=""
      style={{ width: Math.min(available, 320) }}
      className="flex min-h-0 shrink-0 flex-col overflow-hidden border-l border-sidebar-border bg-(--shell-frame)"
    >
      {panel}
    </aside>
  )
}
