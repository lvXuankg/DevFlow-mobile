import type { AvatarGroupPerson, AvatarTone } from '@/components/ui';
import { readAssigneeIds, type TaskAssigneeFields } from '@/lib/assignees';
import type { WorkspaceMemberSummary } from '@/types/task';

const AVATAR_TONES: readonly AvatarTone[] = ['indigo', 'sky', 'violet', 'emerald'];

/** Stable avatar tone, so one person keeps the same colour across every board view. */
export function getAvatarToneForId(id: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

/** Resolves every assignee of a task; people missing from the loaded members still count. */
export function buildAssigneeAvatars(
  task: TaskAssigneeFields,
  findMember: (userId: string) => WorkspaceMemberSummary | undefined,
  formatName: (member: WorkspaceMemberSummary) => string = (member) => member.fullName,
): AvatarGroupPerson[] {
  return readAssigneeIds(task).map((userId) => {
    const member = findMember(userId);
    return {
      name: member ? formatName(member) : '',
      uri: member?.avatarUrl ?? null,
      tone: getAvatarToneForId(userId),
    };
  });
}
