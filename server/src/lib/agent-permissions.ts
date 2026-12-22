import { LOW_TRUST_REVIEW_PRESET, type PermissionKey } from "@paperclipai/shared";

/** Direct grants for newly activated standard agents. Existing agents are not backfilled. */
export const NEW_STANDARD_AGENT_DEFAULT_GRANT_KEYS = [
  "agents:read",
  "agents:configure",
  "agents:suggest-changes",
  "skills:create",
  "skills:suggest-changes",
  "tools:manage_connections",
  "tools:manage_profiles",
  "tools:view_audit",
  "audit:view_agent_actions",
  "tools:use",
  "tools:manage_runtime",
  "inbox:manage",
  "tasks:assign",
  "tasks:assign_scope",
  "tasks:manage_active_checkouts",
] as const satisfies readonly PermissionKey[];

export function newStandardAgentGrantScope(
  permissionKey: PermissionKey,
  agentId: string,
): Record<string, unknown> | null {
  if (permissionKey === "tasks:assign_scope") return { subtreeRootAgentId: agentId };
  if (permissionKey === "inbox:manage") return { responsibleUserOnly: true };
  return null;
}

export type NormalizedAgentPermissions = Record<string, unknown> & {
  canCreateAgents: boolean;
  canCreateSkills: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Mirrors the agent-source low-trust markers consumed by
 * resolveCoreTrustPreset: the low-trust review preset (top-level or inside
 * authorizationPolicy) or a low-trust boundary. Defaults must never grant
 * agent-creation authority to a low-trust agent.
 */
export function permissionsImplyLowTrust(permissions: unknown): boolean {
  const record = asRecord(permissions);
  if (!record) return false;
  const authorizationPolicy = asRecord(record.authorizationPolicy);
  return (
    record.trustPreset === LOW_TRUST_REVIEW_PRESET ||
    authorizationPolicy?.trustPreset === LOW_TRUST_REVIEW_PRESET ||
    asRecord(record.reviewPreset)?.id === LOW_TRUST_REVIEW_PRESET ||
    asRecord(authorizationPolicy?.reviewPreset)?.id === LOW_TRUST_REVIEW_PRESET ||
    asRecord(authorizationPolicy?.trustBoundary) !== null
  );
}

/**
 * "create" is the context for permissions arriving on a new-agent write: the
 * hire/create default applies and the resolved value is persisted. "stored"
 * is the context for rows read back from the database: a row without an
 * explicit value stays fail-closed, so the default is never granted
 * retroactively to legacy or malformed records at read or enforcement time.
 */
export type AgentPermissionsContext = "create" | "stored";

export function defaultAgentPermissions(
  options?: { lowTrust?: boolean; context?: AgentPermissionsContext },
): NormalizedAgentPermissions {
  return {
    canCreateAgents: options?.context === "create" && options?.lowTrust !== true,
    canCreateSkills: true,
  };
}

export function normalizeAgentPermissions(
  permissions: unknown,
  options?: { context?: AgentPermissionsContext },
): NormalizedAgentPermissions {
  const defaults = defaultAgentPermissions({
    lowTrust: permissionsImplyLowTrust(permissions),
    context: options?.context ?? "stored",
  });
  const record = asRecord(permissions);
  if (!record) {
    return options?.context === "create" ? withDefaultAssignmentProtection(defaults) : defaults;
  }

  const normalized: NormalizedAgentPermissions = {
    ...record,
    canCreateAgents:
      typeof record.canCreateAgents === "boolean"
        ? record.canCreateAgents
        : defaults.canCreateAgents,
    canCreateSkills:
      typeof record.canCreateSkills === "boolean"
        ? record.canCreateSkills
        : defaults.canCreateSkills,
  };
  return options?.context === "create" ? withDefaultAssignmentProtection(normalized) : normalized;
}

/**
 * New agents start protected: only members whose tasks:assign grant covers
 * the agent can assign it work. An explicit assignmentPolicy or agentVisibility
 * in the request is kept as given. Applied only on the "create" context, so
 * existing agents are never changed retroactively.
 */
export function withDefaultAssignmentProtection<T extends Record<string, unknown>>(permissions: T): T {
  const policy = asRecord(permissions.authorizationPolicy);
  if (policy && (policy.assignmentPolicy !== undefined || policy.agentVisibility !== undefined)) {
    return permissions;
  }
  return {
    ...permissions,
    authorizationPolicy: { ...(policy ?? {}), assignmentPolicy: { mode: "protected" } },
  };
}

/**
 * The parts of an agent's authorization policy that decide who may assign it
 * work, as a comparable string. Only owners and admins may change these.
 */
export function assignmentProtectionFingerprint(permissions: unknown): string {
  const policy = asRecord(asRecord(permissions)?.authorizationPolicy);
  const assignmentPolicy = asRecord(policy?.assignmentPolicy);
  const visibility = asRecord(policy?.agentVisibility);
  const protectedAgent = asRecord(policy?.protectedAgent);
  return JSON.stringify([
    assignmentPolicy?.mode ?? null,
    assignmentPolicy?.protectedAgentRequiresApproval ?? null,
    visibility?.mode ?? null,
    visibility?.hiddenFromDefaultDirectory ?? null,
    protectedAgent?.blockAssignment ?? null,
    protectedAgent?.requiresApproval ?? null,
  ]);
}

/**
 * Create-request permissions for an actor who may not manage protection: the
 * new agent is always protected, whatever assignment mode the request asked for.
 */
export function forceAssignmentProtection(permissions: unknown): Record<string, unknown> {
  const record = asRecord(permissions) ?? {};
  const policy = asRecord(record.authorizationPolicy) ?? {};
  const assignmentPolicy = asRecord(policy.assignmentPolicy) ?? {};
  return {
    ...record,
    authorizationPolicy: { ...policy, assignmentPolicy: { ...assignmentPolicy, mode: "protected" } },
  };
}
