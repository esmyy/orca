// Resolve chat-capable models on the project's host even before it has a checkout.
import { useMemo } from 'react'
import type { ChatProject } from './projects'
import { isBotAgent } from '../../../../shared/bot-types'
import {
  agentDetectionTargetForHost,
  useAgentDetectionTargetForWorktree
} from '@/lib/agent-session/launch/inventory/useAgentDetectionTarget'
import {
  agentMenuRowSupportsChat,
  agentPickerSurfaceReady
} from '../../../../shared/agent-launch/picker/agent-launch-picker-rows'
import { listAgentMenuRows } from '../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import { useAgentMenuObservation } from '../agent/launch-menu/use-new-tab-agent-menu-rows'

export function useDraftModels(
  id: string | undefined,
  project: ChatProject | undefined,
  hostId: ChatProject['hostId'],
  bot: boolean
) {
  const target = useAgentDetectionTargetForWorktree(id ?? null)
  const detection = useMemo(
    () => (id ? target : agentDetectionTargetForHost(hostId)),
    [target, id, hostId]
  )
  const launchTarget =
    id ??
    (project
      ? {
          workspace: {
            kind: project.git ? ('git-worktree' as const) : ('folder' as const),
            repoId: project.repo?.id,
            executionHostId: hostId
          }
        }
      : null)
  const { model: raw } = useAgentMenuObservation(launchTarget, true, detection, {
    includeChatOnlyInstalled: true
  })
  return useMemo(
    () =>
      raw.state === 'settled'
        ? {
            ...raw,
            rows: listAgentMenuRows(raw.rows)
              .filter(
                (row) =>
                  agentMenuRowSupportsChat(row) &&
                  agentPickerSurfaceReady({ rows: [row] }, 'chat') &&
                  (!bot || isBotAgent(row.agent))
              )
              .map((row) => ({ ...row, kind: 'chat' as const }))
          }
        : raw,
    [raw, bot]
  )
}
