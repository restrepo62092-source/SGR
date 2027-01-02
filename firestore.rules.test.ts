/**
 * Test plan / assertions for Firestore Security Rules (SGR-Control Pro).
 * Documents expected allow/deny behavior across roles and invariants.
 */
export interface RulesTestCase {
  id: string;
  actor: 'anon' | 'unverified' | 'admin' | 'ordenador' | 'supervisor' | 'contratista' | 'auditor';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'ALLOW' | 'DENY';
  rationale: string;
}

export const RULES_TEST_MATRIX: RulesTestCase[] = [
  { id: 'T01', actor: 'anon', operation: 'list', path: '/projects', expected: 'DENY', rationale: 'No anonymous access to institutional projects.' },
  { id: 'T02', actor: 'unverified', operation: 'get', path: '/projects/caso-a', expected: 'DENY', rationale: 'Requires email_verified == true.' },
  { id: 'T03', actor: 'contratista', operation: 'update', path: '/projects/caso-a', expected: 'DENY', rationale: 'Contractors cannot mutate official project records.' },
  { id: 'T04', actor: 'auditor', operation: 'create', path: '/contracts/ctr-99', expected: 'DENY', rationale: 'External auditors are strictly read-only.' },
  { id: 'T05', actor: 'ordenador', operation: 'update', path: '/audit_log/log-1', expected: 'DENY', rationale: 'Audit log is strictly append-only (no update).' },
  { id: 'T06', actor: 'admin', operation: 'delete', path: '/audit_log/log-1', expected: 'DENY', rationale: 'Audit log is strictly append-only (no delete even for admin).' },
  { id: 'T07', actor: 'contratista', operation: 'list', path: '/audit_log', expected: 'DENY', rationale: 'Least privilege: contractors cannot dump institutional audit log.' },
  { id: 'T08', actor: 'supervisor', operation: 'update', path: '/system_config/active', expected: 'DENY', rationale: 'Only admins/ordenador can modify system normative parameters.' },
  { id: 'T09', actor: 'ordenador', operation: 'update', path: '/projects/caso-a', expected: 'ALLOW', rationale: 'Authorized ORDENADOR_GASTO can update valid project state.' },
  { id: 'T10', actor: 'admin', operation: 'update', path: '/users/user-2', expected: 'ALLOW', rationale: 'Only admins can manage RBAC role assignments.' },
  { id: 'T11', actor: 'auditor', operation: 'update', path: '/users/auditor-1', expected: 'DENY', rationale: 'Users cannot self-escalate their role.' },
  { id: 'T12', actor: 'admin', operation: 'create', path: '/smmlv_vigencias/2027', expected: 'ALLOW', rationale: 'Admins can register annual SMMLV decrees for Ley 80 Art. 40 Par. checks.' },
];
