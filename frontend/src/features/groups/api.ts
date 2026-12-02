import { api } from '@/lib/api';

export interface GroupListItem {
  id: string;
  name: string;
  description?: string | null;
  type: 'ROTATIVE' | 'FIXED_CAPITAL';
  currency: string;
  contributionAmount: string;
  periodicity: string;
  plannedCycles: number;
  status: string;
  _count: { members: number; cycles: number };
}

export async function fetchGroups(): Promise<GroupListItem[]> {
  return (await api.get('/groups')).data;
}

export async function fetchGroup(id: string) {
  return (await api.get(`/groups/${id}`)).data;
}

export async function fetchDashboard(id: string) {
  return (await api.get(`/groups/${id}/dashboard`)).data;
}

export async function fetchMembers(id: string) {
  return (await api.get(`/groups/${id}/members`)).data;
}

export async function fetchMyContributions(id: string) {
  return (await api.get(`/groups/${id}/members/me/contributions`)).data;
}

export async function fetchMyOpenPositions(id: string) {
  return (await api.get(`/groups/${id}/members/me/open-positions`)).data;
}

export async function fetchCycles(id: string) {
  return (await api.get(`/groups/${id}/cycles`)).data;
}

export async function fetchCycle(groupId: string, cycleId: string) {
  return (await api.get(`/groups/${groupId}/cycles/${cycleId}`)).data;
}

export async function createGroup(payload: Record<string, unknown>) {
  return (await api.post('/groups', payload)).data;
}

export async function deleteGroup(groupId: string) {
  return (await api.delete(`/groups/${groupId}`)).data;
}

export async function updateGroup(groupId: string, payload: Record<string, unknown>) {
  return (await api.patch(`/groups/${groupId}`, payload)).data;
}

export async function drawOrder(groupId: string, mode: 'RANDOM' | 'MANUAL', manualOrder?: string[]) {
  return (await api.post(`/groups/${groupId}/draw`, { mode, manualOrder })).data;
}

export async function previewDistribution(groupId: string, cycleId: string) {
  return (await api.post(`/groups/${groupId}/cycles/${cycleId}/distribute/preview`)).data;
}

export async function confirmDistribution(groupId: string, cycleId: string, confirmationToken: string) {
  return (await api.post(`/groups/${groupId}/cycles/${cycleId}/distribute/confirm`, { confirmationToken })).data;
}

export async function openCycle(groupId: string, cycleId: string) {
  return (await api.post(`/groups/${groupId}/cycles/${cycleId}/open`)).data;
}

export async function updateCycle(
  groupId: string,
  cycleId: string,
  payload: { startDate?: string; endDate?: string },
) {
  return (await api.patch(`/groups/${groupId}/cycles/${cycleId}`, payload)).data;
}

export async function recordPayment(
  groupId: string,
  cycleId: string,
  memberId: string,
  payload: { amount: number; mode?: string; notes?: string; proofUrl?: string; paidAt?: string },
) {
  return (await api.post(`/groups/${groupId}/cycles/${cycleId}/contributions/${memberId}/pay`, payload)).data;
}

export type InvitableRole = 'MEMBER' | 'TREASURER' | 'AUDITOR';

export async function invite(groupId: string, email: string, role: InvitableRole = 'MEMBER') {
  return (await api.post(`/groups/${groupId}/invitations`, { email, role })).data;
}

export async function listPendingInvitations(groupId: string) {
  return (await api.get(`/groups/${groupId}/invitations`)).data;
}

export async function revokeInvitation(groupId: string, invitationId: string) {
  return (await api.delete(`/groups/${groupId}/invitations/${invitationId}`)).data;
}

export async function updateMember(
  groupId: string,
  memberId: string,
  payload: { role?: string; status?: string; suspensionReason?: string },
) {
  return (await api.patch(`/groups/${groupId}/members/${memberId}`, payload)).data;
}

export async function fetchPenaltyAccount(groupId: string) {
  return (await api.get(`/groups/${groupId}/penalty-account`)).data;
}

export async function addPenaltyMovement(
  groupId: string,
  payload: { kind: 'CREDIT' | 'DEBIT'; amount: number; reason: string; memberId?: string },
) {
  return (await api.post(`/groups/${groupId}/penalty-account/movements`, payload)).data;
}

export async function payManualPenalty(
  groupId: string,
  movementId: string,
  payload: { amount: number; paidAt?: string; notes?: string },
) {
  return (await api.post(`/groups/${groupId}/penalty-account/movements/${movementId}/pay`, payload)).data;
}

export async function fetchSolidarityFund(groupId: string) {
  return (await api.get(`/groups/${groupId}/solidarity-fund`)).data;
}

export async function addSolidarityMovement(
  groupId: string,
  payload: { kind: 'CREDIT' | 'DEBIT'; amount: number; reason: string; memberId?: string },
) {
  return (await api.post(`/groups/${groupId}/solidarity-fund/movements`, payload)).data;
}

export async function fetchCashAccounts(groupId: string) {
  return (await api.get(`/groups/${groupId}/cash-accounts`)).data;
}

export async function fetchCashAccountDetail(groupId: string, memberId: string) {
  return (await api.get(`/groups/${groupId}/cash-accounts/${memberId}`)).data;
}

export async function addCashMovement(
  groupId: string,
  memberId: string,
  payload: { kind: 'CREDIT' | 'DEBIT'; amount: number; reason: string },
) {
  return (await api.post(`/groups/${groupId}/cash-accounts/${memberId}/movements`, payload)).data;
}

// --- Cas de solidarité ---
export async function fetchSolidarityCases(groupId: string) {
  return (await api.get(`/groups/${groupId}/solidarity-cases`)).data;
}

export async function fetchSolidarityCase(groupId: string, caseId: string) {
  return (await api.get(`/groups/${groupId}/solidarity-cases/${caseId}`)).data;
}

export async function createSolidarityCase(
  groupId: string,
  payload: {
    title: string;
    description?: string;
    amountPerMember: number;
    dueDate: string;
    penaltyRule?: { type: 'NONE' | 'FIXED' | 'PERCENT'; value?: number; perDay?: boolean };
  },
) {
  return (await api.post(`/groups/${groupId}/solidarity-cases`, payload)).data;
}

export async function updateSolidarityCase(
  groupId: string,
  caseId: string,
  payload: Record<string, unknown>,
) {
  return (await api.patch(`/groups/${groupId}/solidarity-cases/${caseId}`, payload)).data;
}

export async function closeSolidarityCase(groupId: string, caseId: string) {
  return (await api.post(`/groups/${groupId}/solidarity-cases/${caseId}/close`)).data;
}

export async function deleteSolidarityCase(groupId: string, caseId: string) {
  return (await api.delete(`/groups/${groupId}/solidarity-cases/${caseId}`)).data;
}

export async function recordCasePayment(
  groupId: string,
  caseId: string,
  contributionId: string,
  payload: { amount: number; paidAt?: string; notes?: string },
) {
  return (await api.post(
    `/groups/${groupId}/solidarity-cases/${caseId}/contributions/${contributionId}/pay`,
    payload,
  )).data;
}

// ---- Paiements signalés par les membres ----
export type PaymentMode = 'MANUAL' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CARD';
export type DeclarationStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export interface DeclarePaymentPayload {
  kind: 'CONTRIBUTION' | 'MANUAL_PENALTY' | 'CASH_ACCOUNT_TOPUP' | 'SOLIDARITY_CASE';
  contributionId?: string;
  penaltyMovementId?: string;
  solidarityCaseContributionId?: string;
  amount: number;
  mode: PaymentMode;
  paidAt?: string;
  reference?: string;
  note?: string;
}

export async function declarePayment(groupId: string, payload: DeclarePaymentPayload) {
  return (await api.post(`/groups/${groupId}/payment-declarations`, payload)).data;
}

export async function listPaymentDeclarations(groupId: string, status?: DeclarationStatus) {
  return (await api.get(`/groups/${groupId}/payment-declarations`, { params: status ? { status } : {} })).data;
}

export async function confirmPaymentDeclaration(groupId: string, id: string) {
  return (await api.post(`/groups/${groupId}/payment-declarations/${id}/confirm`)).data;
}

export async function rejectPaymentDeclaration(groupId: string, id: string, reason: string) {
  return (await api.post(`/groups/${groupId}/payment-declarations/${id}/reject`, { reason })).data;
}

export async function cancelPaymentDeclaration(groupId: string, id: string) {
  return (await api.post(`/groups/${groupId}/payment-declarations/${id}/cancel`)).data;
}
