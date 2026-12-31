export const DATA_VERSION = 4

export function createSeed() {
  return {
    dataVersion: DATA_VERSION,
    workspace: "FlowGrid",
    currentUserId: null,
    users: [],
    projects: [],
    tasks: [],
    comments: [],
    inbox: [],
    portfolios: [],
    goals: [],
    pages: [],
    messages: [],
    teams: [],
    forms: [],
    rules: [],
    bundles: [],
    templates: [],
    serviceAccounts: [],
    auditLog: [],
    apps: [],
    timesheets: [],
    sandboxes: [],
    clients: [],
    taskTypes: [
      { id: "tt1", name: "Task" },
      { id: "tt2", name: "Milestone" },
      { id: "tt3", name: "Approval" },
    ],
    org: {
      domain: "",
      branding: { color: "#ff584a", name: "FlowGrid" },
      saml: { enabled: false, entityId: "", ssoUrl: "" },
      scim: { enabled: false, endpoint: "/api/scim/v2" },
      mfa: { required: false },
      ipAllowlist: [],
      hipaa: false,
      ekm: { enabled: false, eligible: true },
      dataResidency: "",
      guestInvite: "admins",
      autoRemoveGuestsDays: 90,
      trustedDomains: [],
      attachmentsDisabled: false,
      mobileApp: true,
      videoRecording: true,
      formAccess: "anyone",
      customRoles: true,
      readOnlyLinks: true,
      ai: { requestsUsed: 0, requestsCap: 250, studioCredits: 200000, studioUsed: 0 },
      announcements: [],
      onboarding: { custom: false },
      multiOrg: false,
    },
  }
}

export function migrateState(state) {
  const fresh = createSeed()
  if (!state || typeof state !== "object" || state.dataVersion !== DATA_VERSION) {
    return fresh
  }
  const next = { ...fresh, ...state, dataVersion: DATA_VERSION, org: { ...fresh.org, ...(state.org || {}) } }
  delete next.org.plan
  delete next.org.sla
  return next
}
