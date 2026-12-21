// Choose capabilities and an existing environment independently before the first message.
import { useDraftModels } from './use-draft-models'
import { useState, useRef } from 'react'
import {
  ArrowUp,
  ChevronDown,
  GitBranch,
  Folder,
  Bot as BotIcon,
  Plus,
  SlidersHorizontal,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { isBotAgent } from '../../../../shared/bot-types'
import { AgentLaunchPicker } from '../agent/AgentLaunchPicker'
import { getHeaderCreateWorkspaceTarget } from '../sidebar/worktree-list/rows/header-create-workspace-target'
import { Button } from '../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '../ui/dropdown-menu'
import { ProjectOverview } from './ProjectOverview'
import {
  clearConversationView,
  useConversationView,
  updateEnvironment,
  type Draft
} from './conversation-navigation'
import {
  branchName,
  defaultBranch,
  draftWorkspace,
  useChatProjects,
  useProjectRows,
  useDefaultRef
} from './projects'
import { DraftTitle } from './ConversationTitle'
import { sendConversation, type Choice } from './send-conversation'

// Keep unsent text only in this window. Home drafts have their own history.
const unsent = new Map<string, string>()
function Selector({
  label,
  icon,
  children,
  disabled,
  iconOnly
}: {
  label: string
  icon: React.ReactNode
  children: React.ReactNode
  disabled?: boolean
  iconOnly?: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size={iconOnly ? 'icon-sm' : 'sm'}
          aria-label={label}
          variant="ghost"
          disabled={disabled}
          className="min-w-0 max-w-52 gap-1 text-xs"
        >
          {icon}
          {!iconOnly && (
            <>
              <span className="truncate">{label}</span>
              <ChevronDown className="size-3" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 max-w-sm overflow-y-auto">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function ConversationDraft({ draft }: { draft: Draft }) {
  const t = useTranslate()
  const projects = useChatProjects()
  const bots = useBots(useBotsEnabled()).filter((bot) => !bot.shareViewer && !bot.paused)
  const { projectKey, workspaceId: selected } = draft
  const [botKey, setBotKey] = useState(draft.botKey)
  const project = projects.find((p) => p.key === projectKey)
  const bot = bots.find((item) => botRefKey(item) === botKey)
  const rows = useProjectRows(project)
  const ref = useDefaultRef(project)

  const workspace = project ? draftWorkspace(project, rows, ref ?? null, selected) : undefined
  const id =
    workspace?.id ?? (!project && bot ? folderWorkspaceKey(bot.folderWorkspaceId) : undefined)
  const hostId = project?.hostId ?? bot?.hostId ?? 'local'
  const model = useDraftModels(id, project, hostId, !!bot)
  const [picked, setChoice] = useState<Choice & { hostId: typeof hostId }>()
  const choice = picked?.hostId === hostId ? picked : undefined
  const available = model.state === 'settled' ? model.rows : []
  const agent =
    choice?.agent ??
    available.find((row) => row.agent === bot?.agent)?.agent ??
    available[0]?.agent ??
    null
  const unsupported =
    !!choice && model.state === 'settled' && !available.some((row) => row.agent === choice.agent)
  const key = JSON.stringify([
    useAppStoreKey('activeOrcaProfileId'),
    draft.projectKey,
    draft.botKey,
    !!draft.home
  ])
  const [text, setText] = useState(() => unsent.get(key) ?? '')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const unavailable = (!!projectKey && !workspace) || (!!botKey && (!bot || bot.hostId !== hostId))
  const ready =
    !busy &&
    !unavailable &&
    !!text.trim() &&
    agent &&
    model.state === 'settled' &&
    model.rows.some((row) => row.agent === agent)
  const send = async () => {
    if (!ready || !agent || sending.current) {
      return
    }
    sending.current = true
    setBusy(true)
    try {
      if (!(await sendConversation(text.trim(), choice ?? { agent }, project, workspace, bot))) {
        throw new Error('conversation_unavailable')
      }
      if (unsent.get(key) === text) {
        unsent.delete(key)
      }
      setText('')
    } catch (error) {
      console.warn('Could not start conversation', error)
      toast.error(
        t(
          'conversation.failed',
          'Could not start the chat. Check the workspace, agent and host version.'
        )
      )
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  const create = () => {
    const repo = project?.repo
    if (!repo) {
      return
    }
    const state = useAppStore.getState()
    appStoreActions.openModal('new-workspace-composer', {
      initialRepoId: repo.id,
      initialBaseBranch: workspace?.branch ? branchName(workspace.branch) : (ref ?? undefined),
      ...getHeaderCreateWorkspaceTarget(repo, state.repos, state.projectHostSetups, {
        hostLocalized: true
      }),
      telemetrySource: 'sidebar'
    })
  }
  const title = draft.home
    ? t('bots.chats.home', 'Home Chat')
    : t('bots.chats.untitled', 'New chat')
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex h-(--app-header-height) shrink-0 items-center justify-between border-b px-3 text-xs text-muted-foreground">
        <DraftTitle draft={draft} title={title} bot={bot} project={project} />
        <Button
          className="titlebar-no-drag"
          variant="ghost"
          size="icon-xs"
          aria-label={t('common.close', 'Close')}
          onClick={clearConversationView}
        >
          <X />
        </Button>
      </div>
      <ProjectOverview
        draft={draft}
        project={project}
        workspace={workspace}
        count={rows.length}
        title={bot?.name ?? title}
        create={create}
      />
      <div className="scrollbar-sleek max-h-[60%] shrink-0 overflow-y-auto px-4 pb-4 pt-2">
        <div className="mx-auto w-full max-w-(--chat-content-max-width)">
          <div className="rounded-2xl border bg-background p-2 shadow-sm focus-within:border-ring">
            <textarea
              autoFocus
              disabled={busy}
              rows={3}
              placeholder={t('conversation.prompt', 'Ask a question or describe a task')}
              aria-label={title}
              className="block w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
              value={text}
              onChange={(e) => {
                if (draft.resumeRecent) {
                  useConversationView.setState({ draft: { ...draft, resumeRecent: false } })
                }
                unsent.set(key, e.target.value)
                setText(e.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !isImeOwnedKeyboardEvent(event)) {
                  event.preventDefault()
                  void send()
                }
              }}
            />
            <div className="flex flex-wrap items-center gap-1">
              <Selector
                disabled={busy}
                icon={bot ? <BotIcon /> : <Plus />}
                label={bot?.name ?? t('conversation.addBot', 'Add Bot')}
                iconOnly={!bot}
              >
                <DropdownMenuItem
                  onSelect={() => {
                    setBotKey(undefined)
                  }}
                >
                  {t('conversation.noBot', 'No Bot')}
                </DropdownMenuItem>
                {bots.map((item) => (
                  <DropdownMenuItem
                    key={botRefKey(item)}
                    disabled={!!project && item.hostId !== project.hostId}
                    onSelect={() => {
                      setBotKey(botRefKey(item))
                      if (choice && !isBotAgent(choice.agent)) {
                        setChoice(undefined)
                      }
                    }}
                  >
                    {item.name}
                    {item.hostId !== 'local' ? ` · ${item.hostId}` : ''}
                  </DropdownMenuItem>
                ))}
              </Selector>
              <Selector
                disabled={busy || draft.home}
                icon={<Folder />}
                label={project?.name ?? t('conversation.project', 'Project')}
              >
                <DropdownMenuItem
                  onSelect={() => {
                    updateEnvironment()
                  }}
                >
                  {t('conversation.noProject', 'No project')}
                </DropdownMenuItem>
                {projects.map((p) => (
                  <DropdownMenuItem
                    key={p.key}
                    disabled={!!bot && p.hostId !== bot.hostId}
                    onSelect={() => {
                      updateEnvironment(p.key)
                    }}
                  >
                    {p.name}
                    {p.hostId !== 'local' ? ` · ${p.hostId}` : ''}
                  </DropdownMenuItem>
                ))}
              </Selector>
              {project && (
                <Selector
                  disabled={busy}
                  icon={project.git ? <GitBranch /> : <Folder />}
                  label={
                    project.git
                      ? workspace
                        ? branchName(workspace.branch) || workspace.displayName
                        : ref
                          ? defaultBranch(ref)
                          : t('conversation.branch', 'Branch')
                      : t('conversation.manage', 'Manage workspaces')
                  }
                >
                  {project.git &&
                    rows.map((row) => (
                      <DropdownMenuItem
                        key={row.id}
                        onSelect={() => {
                          updateEnvironment(project.key, row.id)
                        }}
                      >
                        <span className="truncate">
                          {branchName(row.branch) || row.displayName}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">{row.path}</span>
                      </DropdownMenuItem>
                    ))}
                  {project.git && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={create}>
                        <Plus />
                        {t('conversation.create', 'New Worktree')}
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuItem onSelect={() => useConversationView.setState({ manage: true })}>
                    <SlidersHorizontal />
                    {t('conversation.manage', 'Manage workspaces')}
                  </DropdownMenuItem>
                </Selector>
              )}
              <div className="ml-auto min-w-0 max-w-full flex-1 basis-36">
                <AgentLaunchPicker
                  inline
                  model={model}
                  agent={agent}
                  disabled={busy}
                  worktreeId={id}
                  value={choice?.draft}
                  selectAgentOnTab
                  onPick={(agent, draft, entry) => setChoice({ agent, draft, entry, hostId })}
                />
              </div>
              <Button
                className="ml-auto rounded-full"
                size="icon-sm"
                aria-label={t('conversation.send', 'Send')}
                disabled={!ready}
                onClick={() => void send()}
              >
                <ArrowUp />
              </Button>
            </div>
          </div>
          {unsupported && (
            <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
              {t('conversation.chooseModel', 'Select a model available on this host.')}
            </p>
          )}
          {unavailable && (
            <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
              {project?.git && !selected && ref === undefined
                ? t('conversation.detecting', 'Looking up the default branch…')
                : project?.git && ref && !selected
                  ? t(
                      'conversation.missing',
                      'No workspace is checked out on {{branch}}. Choose an existing workspace or create a Worktree.',
                      { branch: defaultBranch(ref) }
                    )
                  : t('conversation.unavailable', 'Choose an available workspace or Bot.')}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
