import { describe, expect, it } from "vitest";
import {
  applyMemberAssignmentAccess,
  hasProtectedAssignmentPolicy,
  isAssignmentProtectedAgent,
  readMemberAssignmentAccess,
  sameMemberAssignmentAccess,
  withAssignmentProtection,
} from "./member-task-assignment";

const otherGrants = [
  { permissionKey: "tools:use" as const, scope: null },
  { permissionKey: "users:invite" as const, scope: null },
];

describe("readMemberAssignmentAccess", () => {
  it("reads no grant, an unscoped grant and an agent-scoped grant", () => {
    expect(readMemberAssignmentAccess(otherGrants)).toEqual({ mode: "none", agentIds: [] });
    expect(readMemberAssignmentAccess([...otherGrants, { permissionKey: "tasks:assign", scope: null }]))
      .toEqual({ mode: "all", agentIds: [] });
    expect(readMemberAssignmentAccess([{ permissionKey: "tasks:assign", scope: { agentIds: ["a", "b"], agentId: "a" } }]))
      .toEqual({ mode: "selected", agentIds: ["a", "b"] });
  });

  it("treats an empty agent list as unrestricted, matching the server", () => {
    expect(readMemberAssignmentAccess([{ permissionKey: "tasks:assign", scope: { agentIds: [] } }]))
      .toEqual({ mode: "all", agentIds: [] });
  });

  it("marks project or subtree scopes as custom", () => {
    expect(readMemberAssignmentAccess([{ permissionKey: "tasks:assign", scope: { projectIds: ["p"] } }]).mode).toBe("custom");
    expect(readMemberAssignmentAccess([{ permissionKey: "tasks:assign", scope: { agentIds: ["a"], subtreeRootAgentId: "a" } }]).mode)
      .toBe("custom");
  });
});

describe("applyMemberAssignmentAccess", () => {
  const current = [...otherGrants, { permissionKey: "tasks:assign" as const, scope: null }];

  it("replaces only tasks:assign and keeps every other grant", () => {
    expect(applyMemberAssignmentAccess(current, { mode: "selected", agentIds: ["a", "a", "b"] })).toEqual([
      ...otherGrants,
      { permissionKey: "tasks:assign", scope: { agentIds: ["a", "b"] } },
    ]);
    expect(applyMemberAssignmentAccess(otherGrants, { mode: "all", agentIds: [] })).toEqual([
      ...otherGrants,
      { permissionKey: "tasks:assign", scope: null },
    ]);
    expect(applyMemberAssignmentAccess(current, { mode: "none", agentIds: [] })).toEqual(otherGrants);
  });

  it("removes the grant instead of writing an empty agent scope", () => {
    expect(applyMemberAssignmentAccess(current, { mode: "selected", agentIds: [] })).toEqual(otherGrants);
  });

  it("keeps a custom scope unchanged", () => {
    const custom = [...otherGrants, { permissionKey: "tasks:assign" as const, scope: { projectIds: ["p"] } }];
    expect(applyMemberAssignmentAccess(custom, { mode: "custom", agentIds: [] })).toEqual(custom);
  });
});

describe("sameMemberAssignmentAccess", () => {
  it("ignores order and treats an empty selection as none", () => {
    expect(sameMemberAssignmentAccess({ mode: "selected", agentIds: ["a", "b"] }, { mode: "selected", agentIds: ["b", "a"] })).toBe(true);
    expect(sameMemberAssignmentAccess({ mode: "selected", agentIds: [] }, { mode: "none", agentIds: [] })).toBe(true);
    expect(sameMemberAssignmentAccess({ mode: "all", agentIds: [] }, { mode: "none", agentIds: [] })).toBe(false);
  });
});

describe("isAssignmentProtectedAgent", () => {
  it("recognizes protected assignment and private visibility", () => {
    const agent = (authorizationPolicy: unknown) => ({ permissions: { authorizationPolicy } }) as never;
    expect(isAssignmentProtectedAgent(agent({ assignmentPolicy: { mode: "protected" } }))).toBe(true);
    expect(isAssignmentProtectedAgent(agent({ agentVisibility: { mode: "private" } }))).toBe(true);
    expect(isAssignmentProtectedAgent(agent({ assignmentPolicy: { mode: "company_default" } }))).toBe(false);
    expect(isAssignmentProtectedAgent({ permissions: {} } as never)).toBe(false);
  });
});

describe("withAssignmentProtection", () => {
  it("changes only assignmentPolicy.mode and keeps the other policy sections", () => {
    const permissions = {
      canCreateAgents: false,
      authorizationPolicy: {
        trustPreset: "low_trust_review",
        trustBoundary: { projectIds: ["p"] },
        assignmentPolicy: { mode: "company_default", note: "kept" },
      },
    } as never;
    expect(withAssignmentProtection(permissions, true)).toEqual({
      trustPreset: "low_trust_review",
      trustBoundary: { projectIds: ["p"] },
      assignmentPolicy: { mode: "protected", note: "kept" },
    });
    expect(withAssignmentProtection({} as never, false)).toEqual({ assignmentPolicy: { mode: "company_default" } });
  });

  it("reports the policy toggle separately from private visibility", () => {
    expect(hasProtectedAssignmentPolicy({ permissions: { authorizationPolicy: { assignmentPolicy: { mode: "protected" } } } } as never)).toBe(true);
    expect(hasProtectedAssignmentPolicy({ permissions: { authorizationPolicy: { agentVisibility: { mode: "private" } } } } as never)).toBe(false);
  });
});
