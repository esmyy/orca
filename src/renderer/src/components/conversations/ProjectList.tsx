// One entry per project. Keep the full workspace manager available for advanced actions.
import { History, SquarePen, Folder, SlidersHorizontal, ArrowLeft } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { selectDrawsWorktreeCardV2 } from '@/store/appearance/worktree-card-style'
import { WORKTREE_CARD_SURFACE_CLASS_NAME } from '../sidebar/workspace-card/surface/worktree-card-frame-geometry'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { Button } from '../ui/button'
import { RepoMark } from '../repo/RepoMark'
import { useBotNavigation } from '../bots/bot-navigation'
import { browseRecent, browseProject, useConversationView } from './conversation-navigation'
import { useChatProjects } from './projects'
import { cn } from '@/lib/class-names'

export function ConversationShortcuts({ onOpen }: { onOpen: () => void }) {
  const t = useTranslate()
  const { scope, draft } = useConversationView()
  const recent = scope?.kind === 'recent'
  const composing = !!draft && !draft.resumeRecent
  return (
    <div className="flex shrink-0 flex-col gap-0.5 px-2 py-1">
      <Button
        variant="ghost"
        size="sm"
        aria-current={(recent && composing) || undefined}
        className="justify-start aria-current:bg-sidebar-accent"
        onClick={() => {
          onOpen()
          browseRecent()
        }}
      >
        <SquarePen />
        {t('bots.chats.untitled', 'New chat')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-current={(recent && !composing) || undefined}
        className="justify-start aria-current:bg-sidebar-accent"
        onClick={() => {
          onOpen()
          browseRecent(true)
        }}
      >
        <History />
        {t('conversation.recent', 'Recent chats')}
      </Button>
    </div>
  )
}

export function ProjectList({
  children,
  onOpen,
  full
}: {
  children: ReactNode
  onOpen: () => void
  full: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const projects = useChatProjects()
  const v2 = useAppStoreFields(['settings', 'worktreeCardsIntroChoice'], selectDrawsWorktreeCardV2)
  const repoId = useAppStoreKey('activeRepoId')
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const active = useAppStoreKey('activeWorktreeId')
  const bot = useBotNavigation()
  const { scope, manage } = useConversationView()
  const [showManager, setShowManager] = useState(false)
  if (full || !projects.length) {
    return <>{children}</>
  }
  if (manage || showManager) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          className="m-1 justify-start"
          onClick={() => {
            setShowManager(false)
            useConversationView.setState({ manage: false })
          }}
        >
          <ArrowLeft />
          {t('conversation.projects', 'Projects')}
        </Button>
        {children}
      </>
    )
  }
  return (
    <div
      data-worktree-sidebar=""
      className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto pr-2 py-1"
    >
      {projects.map((project) => {
        const selected = scope
          ? scope.kind === 'project' && scope.key === project.key
          : !bot &&
            (!hostId || hostId === project.hostId) &&
            (project.folder ? project.folder.id === active : project.repo?.id === repoId)
        return (
          <button
            key={project.key}
            type="button"
            data-worktree-card-surface="true"
            data-worktree-card-active={selected ? 'primary' : undefined}
            data-worktree-card-v2-active-paint={v2 ? '' : undefined}
            aria-current={selected || undefined}
            title={project.repo?.path ?? project.folder?.path}
            className={cn(
              WORKTREE_CARD_SURFACE_CLASS_NAME,
              'flex w-[calc(100%-0.25rem)] min-w-0 items-center gap-2 py-2 pl-1.25 text-left text-[13px] focus-visible:ring-2 focus-visible:ring-ring',
              selected ? 'font-medium' : 'worktree-sidebar-card-hover'
            )}
            onClick={() => {
              onOpen()
              browseProject(project)
            }}
          >
            {project.repo ? (
              <RepoMark repo={project.repo} />
            ) : (
              <Folder className="size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate">{project.name}</span>
            {project.hostId !== 'local' && (
              <span className="max-w-[40%] truncate text-2xs text-muted-foreground">
                {project.hostId}
              </span>
            )}
          </button>
        )
      })}
      <Button
        variant="ghost"
        size="sm"
        className="mt-1 w-full justify-start text-muted-foreground"
        onClick={() => setShowManager(true)}
      >
        <SlidersHorizontal />
        {t('conversation.manage', 'Manage workspaces')}
      </Button>
    </div>
  )
}
