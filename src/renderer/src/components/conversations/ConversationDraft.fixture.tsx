// The user's active checkout is a feature branch, while the project's default lives elsewhere.
import { setLocalRuntimeCapabilitiesForTests } from '@/runtime/hosts/capabilities/local-runtime-capabilities'
import { STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY } from '../../../../shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { makeRepo } from '../worktree-jump/worktree-jump-palette-test-fixtures'
import { chatPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  botPanelPage,
  fixtureChat,
  fixtureCos,
  stubBotPanel
} from '../../component-fixtures/fixture-bot-panel'
import BotNavigator from '../bots/BotNavigator'
import { ConversationShortcuts, ProjectList } from './ProjectList'
import { useChatProjects } from './projects'
import { useConversationRoute } from './conversation-navigation'
import ConversationDraft from './ConversationDraft'

const repo = {
  ...makeRepo(),
  displayName: 'Payments',
  path: '/tmp/payments',
  worktreeBaseRef: 'origin/main'
}
const rows = ['release/december', 'main', 'fix/receipt'].map((branch, index) =>
  makeWorktree({
    id: `${repo.id}::/tmp/payments-${index}`,
    repoId: repo.id,
    path: index ? `/tmp/payments-${index}` : repo.path,
    branch: `refs/heads/${branch}`,
    isMainWorktree: !index,
    ...(index === 2
      ? { botOwner: { botId: fixtureCos.id, how: 'created' as const, installationId: 'fixture' } }
      : {}),
    displayName: branch,
    hostId: 'local'
  })
)
function Preview() {
  const { draft, scope } = useConversationRoute()
  const project = useChatProjects()[0]
  return (
    <div className="flex h-[540px]">
      <div className="flex w-48 flex-col border-r bg-sidebar">
        <ConversationShortcuts onOpen={() => {}} />
        <ProjectList onOpen={() => {}} full={false}>
          {null}
        </ProjectList>
      </div>
      {draft ? <ConversationDraft key={draft.serial} draft={draft} /> : <div className="flex-1" />}
      <BotNavigator navigation={null} recent={scope?.kind === 'recent'} project={project} />
    </div>
  )
}
export const project = defineFixture({
  width: 1160,
  store: {
    ...botPanelPage(false, 'working'),
    detectedAgentIds: ['claude', 'codex'],
    localDetectedAgentIdsByContext: { host: ['claude', 'codex'] },
    ensureDetectedAgents: async () => ['claude', 'codex'],
    activeView: 'terminal',
    repos: [repo],
    activeRepoId: repo.id,
    activeWorktreeId: rows[0].id,
    activeWorkspaceExecutionHostId: 'local',
    worktreesByRepo: { [repo.id]: rows }
  },
  setup() {
    setLocalRuntimeCapabilitiesForTests([STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY])
    stubBotPanel(
      {
        workers: [],
        inProgress: [],
        completed: [],
        automations: [],
        waits: [],
        upNext: { state: { running: false, seenAt: 1 }, items: [] }
      },
      fixtureCos,
      [
        fixtureChat('receipt-review', 'Review receipt changes', {
          running: ['Check formatting', 'Validate totals'].map((title, index) => ({
            title,
            key: `receipt-${index}`,
            state: 'running',
            startedAt: 1,
            worktreeId: rows[2].id,
            paneKey: chatPaneKey(`receipt-${index}`)
          }))
        })
      ]
    )()
  },
  interact(frame) {
    frame.querySelector<HTMLButtonElement>('[data-worktree-card-surface]')?.click()
  },
  render: () => <Preview />
})
