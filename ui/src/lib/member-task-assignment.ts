import type { Agent, PermissionKey } from "@paperclipai/shared";

/**
 * Member task-assignment access to protected agents.
 *
 * Any non-viewer member may assign work to an unprotected agent. A protected
 * agent (its `authorizationPolicy` marks assignment protected, or the agent is
 * private) accepts work only from members whose explicit `tasks:assign` grant
 * covers it. This module reads and rewrites that one grant and leaves every
 * other grant on the member untouched.
 */

export type MemberAssignmentMode = "all" | "selected" | "none" | "custom";

export type MemberAssignmentAccess = {
  mode: MemberAssignmentMode;
  /** Agent ids the grant names when mode is "selected". */
  agentIds: string[];
};

export type GrantInput = {
  permissionKey: PermissionKey;
  scope?: Record<string, unknown> | null;
};

const TASK_ASSIGN: PermissionKey = "tasks:assign";
const AGENT_SCOPE_KEYS = ["agentId", "agentIds"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
  if (typeof value === "string") return value.trim() ? [value] : [];
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
  return [];
}

/** Read how a member's `tasks:assign` grant covers protected agents. */
export function readMemberAssignmentAccess(grants: ReadonlyArray<GrantInput>): MemberAssignmentAccess {
  const grant = grants.find((entry) => entry.permissionKey === TASK_ASSIGN);
  if (!grant) return { mode: "none", agentIds: [] };
  const scope = grant.scope;
  if (!scope || Object.keys(scope).length === 0) return { mode: "all", agentIds: [] };
  const keys = Object.keys(scope);
  if (keys.every((key) => (AGENT_SCOPE_KEYS as readonly string[]).includes(key))) {
    const agentIds = [...new Set(AGENT_SCOPE_KEYS.flatMap((key) => stringList(scope[key])))];
    // The server treats an empty agent list as no constraint at all.
    return agentIds.length > 0 ? { mode: "selected", agentIds } : { mode: "all", agentIds: [] };
  }
  // Project, subtree or other scopes are kept as they are; this editor does not rewrite them.
  return { mode: "custom", agentIds: [] };
}

/**
 * Return the member's full grant list with only `tasks:assign` replaced.
 * "selected" with no agents removes the grant: an empty agent scope would
 * otherwise allow every protected agent.
 */
export function applyMemberAssignmentAccess(
  grants: ReadonlyArray<GrantInput>,
  access: MemberAssignmentAccess,
): GrantInput[] {
  const original = grants.find((entry) => entry.permissionKey === TASK_ASSIGN);
  const others = grants
    .filter((entry) => entry.permissionKey !== TASK_ASSIGN)
    .map((entry) => ({ permissionKey: entry.permissionKey, scope: entry.scope ?? null }));
  if (access.mode === "custom") {
    return original ? [...others, { permissionKey: TASK_ASSIGN, scope: original.scope ?? null }] : others;
  }
  if (access.mode === "all") return [...others, { permissionKey: TASK_ASSIGN, scope: null }];
  const agentIds = [...new Set(access.agentIds)];
  if (access.mode === "selected" && agentIds.length > 0) {
    return [...others, { permissionKey: TASK_ASSIGN, scope: { agentIds } }];
  }
  return others;
}

/** Whether two access values grant the same thing. */
export function sameMemberAssignmentAccess(a: MemberAssignmentAccess, b: MemberAssignmentAccess): boolean {
  const normalize = (value: MemberAssignmentAccess) =>
    value.mode === "selected" && value.agentIds.length === 0 ? "none" : value.mode;
  if (normalize(a) !== normalize(b)) return false;
  if (normalize(a) !== "selected") return true;
  const left = [...new Set(a.agentIds)].sort();
  const right = [...new Set(b.agentIds)].sort();
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/** Whether an agent only accepts work from members whose grant covers it. */
export function isAssignmentProtectedAgent(agent: Pick<Agent, "permissions">): boolean {
  const permissions = isRecord(agent.permissions) ? agent.permissions : null;
  const policy = permissions && isRecord(permissions.authorizationPolicy) ? permissions.authorizationPolicy : null;
  if (!policy) return false;
  const assignmentPolicy = isRecord(policy.assignmentPolicy) ? policy.assignmentPolicy : null;
  const visibility = isRecord(policy.agentVisibility) ? policy.agentVisibility : null;
  return assignmentPolicy?.mode === "protected"
    || visibility?.mode === "private"
    || visibility?.hiddenFromDefaultDirectory === true;
}

/** Whether the agent's own assignment policy is set to protected. */
export function hasProtectedAssignmentPolicy(agent: Pick<Agent, "permissions">): boolean {
  const permissions = isRecord(agent.permissions) ? agent.permissions : null;
  const policy = permissions && isRecord(permissions.authorizationPolicy) ? permissions.authorizationPolicy : null;
  const assignmentPolicy = policy && isRecord(policy.assignmentPolicy) ? policy.assignmentPolicy : null;
  return assignmentPolicy?.mode === "protected";
}

/**
 * The agent's authorization policy with only `assignmentPolicy.mode` changed.
 * The permissions endpoint replaces `authorizationPolicy` as a whole, so every
 * other policy section (trust preset, review preset, boundary, visibility) is
 * carried over unchanged.
 */
export function withAssignmentProtection(
  permissions: Agent["permissions"] | null | undefined,
  isProtected: boolean,
): NonNullable<Agent["permissions"]["authorizationPolicy"]> {
  const current = permissions && isRecord(permissions.authorizationPolicy) ? permissions.authorizationPolicy : {};
  const assignmentPolicy = isRecord(current.assignmentPolicy) ? current.assignmentPolicy : {};
  return {
    ...current,
    assignmentPolicy: { ...assignmentPolicy, mode: isProtected ? "protected" : "company_default" },
  } as NonNullable<Agent["permissions"]["authorizationPolicy"]>;
}
