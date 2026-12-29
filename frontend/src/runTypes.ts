export type RunStatus = 'DRAFT' | 'WAITING_FOR_ANSWER' | 'SPEC_REVIEW' | 'DESIGN_REVIEW' |
  'BUILDING' | 'VERIFYING' | 'REVIEWING' | 'STAGING' | 'DELIVERED' | 'PAUSED' |
  'BUDGET_STOPPED' | 'CANCELLED' | 'FAILED'
export type Agent = 'Product' | 'Architect' | 'QA' | 'Developer' | 'Reviewer' | 'DevOps'
export type RunEvent = { id: number; at: string; agent: Agent; message: string; status: RunStatus }
export type Story = { id: string; title: string; criteria: string[] }
export type Spec = { id: string; version: number; hash: string; createdAt: string; stories: Story[]; questions: {id: string; text: string}[] }
export type Task = { id: string; title: string; storyId: string; dependsOn: string[] }
export type Design = { id: string; version: number; hash: string; createdAt: string; openapi: string; schema: string; tasks: Task[] }
export type Evidence = {
  guide?: string; logs: string[]; healthy: boolean; branch: string; commit: string; digest: string; url: string; diff: string;
  tests: { name: string; status: string; detail: string; storyId?: string }[];
  findings: { severity: string; message: string }[];
  checks: Record<string,boolean>; passed: boolean; reason: string;
  links: {storyId: string; taskId: string; test: string; commit: string; digest: string}[]
}
export type Run = {
  id: string; role: "OWNER" | "REVIEWER" | "MAINTAINER" | "VIEWER"; projectId: string; name: string; status: RunStatus; agent: Agent; brief: string;
  createdAt: string; updatedAt: string; spentCents: number; budgetCents: number; projectSpentCents: number;
  events: RunEvent[]; specs: Spec[]; designs: Design[]; answers: Record<string,string>;
  decisions: {revisionId: string; approved: boolean; hash: string; comment: string; by: string; at: string}[];
  costs: {agent: Agent; cents: number; at: string; model: string}[];
  evidence: Evidence | null;
}
