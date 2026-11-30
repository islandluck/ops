"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";
import { APP_URL, hasAnthropicKey, isBackendConfigured } from "@/lib/config";
import { randomUUID } from "node:crypto";
import {
  addXTarget,
  applyOnboardingForUser,
  createPlannedTask,
  deleteMediaRow,
  dismissOpportunity,
  ensureProvisioned,
  getBriefLocation,
  getDocumentById,
  getMediaRow,
  getOpportunity,
  getPlanningContext,
  saveBriefLocation,
  getXStyleProfile,
  insertMedia,
  listMediaForTask,
  bulkDeleteTasksForUser,
  bulkSetTasksArchivedForUser,
  createNoteForUser,
  deleteNoteForUser,
  deleteTaskForUser,
  getNoteForUser,
  hardResetWorkspace,
  listNotesForUser,
  listReplyOpportunities,
  listXTargets,
  loadBundleForUser,
  markNoteActioned,
  markOpportunityReplied,
  rejectTaskForUser,
  removeXTarget,
  resetBundleForUser,
  saveBundleForUser,
  setAgentBackgroundForUser,
  setDocumentNotionUrl,
  setOpportunityReplies,
  setTaskArchivedForUser,
  setXStyleProfile,
  updateNoteForUser,
  updateTaskAssetContent,
  workspaceIdForUser,
  getUserRoleInWorkspace,
} from "@/lib/db/queries";
import { getViewer } from "@/lib/access/viewer";
import {
  deleteImageAt,
  IMAGE_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_IMAGE_BYTES,
  MAX_LOGO_BYTES,
  uploadAttachmentBytes,
  uploadImageBytes,
  uploadSignatureLogoBytes,
} from "@/lib/media/storage";
import { searchStockImages, stockConfigured, type StockImage } from "@/lib/ai/stock";
import { draftWithClaude } from "@/lib/ai/draft";
import { planTask } from "@/lib/ai/plan";
import { analyzeTweetStyle, cleanUpTweets, growthBoostTweet, suggestReplies } from "@/lib/ai/style";
import { getUserTweets } from "@/lib/integrations/x";
import { makeThreadFromText, parseTweets, postSingleTweetNow, scheduleBulkTweets, scheduleSingleTweet } from "@/lib/agents/social-bulk";
import { getSocialStats } from "@/lib/agents/social-stats";
import { isProviderConfigured, providerByKey } from "@/lib/integrations/registry";
import {
  clearIntegration,
  getValidAccessToken,
  markApiKeyConnected,
  setIntegrationPermissionMode,
  storeProviderTokens,
} from "@/lib/integrations/tokens";
import { getStripeAccount } from "@/lib/integrations/stripe";
import { hsValidateToken } from "@/lib/integrations/hubspot";
import { runCrmRadar } from "@/lib/agents/crm";
import { actionNote, analyzeNote } from "@/lib/agents/notes";
import { createNotionPage } from "@/lib/integrations/notion";
import { runTaskExecution } from "@/lib/integrations/execute";
import { executionKilled } from "@/lib/integrations/guardrails";
import { getTweetById, getUserByUsername, postTweet } from "@/lib/integrations/x";
import { refreshReplyRadar } from "@/lib/agents/reply-radar";
import {
  runAgentForWorkspace,
  runTaskWithAgent,
  type RunAgentResult,
  type RunTaskResult,
} from "@/lib/agents/run";
import {
  runEmailTriage,
  summarizeInboxToExecutive,
  triageMessages,
  type InboxSummaryResult,
  type TriageResult,
} from "@/lib/agents/triage";
import {
  archiveEmail,
  bulkArchive,
  bulkSendReplies,
  getEmailBody,
  getEmailManagerState,
  learnEmailStyleFromSent,
  listAttentionQueue,
  listDraftQueue,
  saveEmailDraft,
  saveEmailSettings,
  sendEmailReply,
  trashEmail,
} from "@/lib/agents/email-manager";
import {
  bulkSendOutboundDrafts,
  addOutboundAttachment,
  composeOutboundDrafts,
  discardOutboundDraft,
  flushDueOutboundDrafts,
  listOutboundDrafts,
  listSentOutbound,
  refineOutboundDraft,
  regenerateOutboundDraft,
  removeOutboundAttachment,
  scheduleOutboundDraft,
  sendOutboundDraft,
  stageOutboundDraft,
  unscheduleOutboundDraft,
  updateOutboundDraft,
} from "@/lib/agents/outbound";
import {
  acceptBoardVerdict,
  advanceBoard,
  alertToTask,
  conveneBoard,
  deleteBoardSession,
  discussWithBoard,
  getBoardSession,
  getBoardroom,
  handVerdictToExecutive,
  markAllAlertsRead,
  resetBoardMember,
  respondToBoard,
  runBoardScan,
  runBoardScanIfDue,
  seedBoardFromOnboarding,
  setAlertStatus,
  setBoardCadence,
  setBoardMission,
  setDirectiveStatus,
  unreadBoardAlertCount,
  updateBoardMember,
} from "@/lib/agents/boardroom";
import {
  activatePlacement,
  createAdCampaign,
  deleteAdCampaign,
  getAdCampaign,
  getPlacement,
  listAdCampaigns,
  pausePlacement,
  publishCreativeToX,
  setCampaignDestination,
  setCreativeStatus,
  suggestCampaigns,
  updateAdCreative,
  xAdsStatus,
} from "@/lib/agents/ads";
import {
  createAssignment,
  createChatChannel,
  deleteChatChannel,
  deleteChatMessage,
  markChannelRead,
  createDelegatedTask,
  createHumanProject,
  createTeamDocument,
  createTeamGoal,
  createTeamEvent,
  updateTeamEvent,
  getTeamEvent,
  listMyNotifications,
  markMyNotificationsRead,
  getNotifyChannels,
  createTeamMeeting,
  createTeamMember,
  deleteAssignment,
  deleteHumanProject,
  deleteTeamDocument,
  deleteTeamEvent,
  deleteTeamGoal,
  deleteTeamMeeting,
  deleteTeamMember,
  assignProjectToMember,
  getMyGoals,
  getTeamCalendar,
  getTeamCalendarRange,
  getGoogleCalendar,
  getTeamDriveFolder,
  setTeamDriveFolder,
  clearTeamDriveFolder,
  browseTeamDrive,
  type DriveBrowse,
  listNotionMeetingPages,
  previewNotionMeeting,
  importNotionMeeting,
  type MeetingImportInput,
  type MeetingPreview,
  type NotionMeetingPage,
  getPortalData,
  getWorkspaceRole,
  isProjectAssignedToMember,
  listAssignmentEvents,
  listAssignments,
  listChatChannels,
  listChatMessages,
  listHumanProjects,
  listMeetingAssignments,
  listMeetingTasks,
  listTeamDocuments,
  listTeamEvents,
  listTeamGoals,
  listTeamMeetings,
  getMemberWorkloads,
  listTeamMembers,
  sendChatMessage,
  setMemberOrg,
  setMemberPageAccess,
  setMyGoalStatus,
  setProjectStages,
  updateAssignment,
  updateHumanProject,
  updateMyAssignmentStatus,
  updateTeamGoal,
  updateTeamMeeting,
  updateTeamMember,
  type AssignmentInput,
  type HumanProjectInput,
  type TeamDocumentInput,
  type TeamEventInput,
  type TeamEventPatch,
  type TeamGoalInput,
  type TeamMeetingInput,
  type TeamMemberInput,
} from "@/lib/agents/team";
import { getTeamAssistantHistory, sendTeamAssistantMessage } from "@/lib/agents/team-assistant";
import {
  acceptInvite,
  acceptInviteWithPassword,
  acceptPendingInvite,
  getInviteByToken,
  inviteTeamMember,
  listInvites,
  revokeInvite,
} from "@/lib/agents/team-invites";
import { clearPlan, getLatestPlan, planApprovalCenter, setTaskPriority } from "@/lib/agents/task-plan";
import type { AssignmentStatus, MeetingTask, Priority } from "@/lib/types";
import type { AdCampaign, AdPlatform, BoardAlertStatus, BoardCadence, BoardDirectiveStatus } from "@/lib/types";
import { getAiUsageReport, isAdminEmail, type AiUsageReport } from "@/lib/ai/report";
import {
  getCommandCenterDoc,
  saveCommandCenterDoc,
  sendGoalsToDeepDive,
  sendGoalsToExecutive,
  suggestGoals,
} from "@/lib/agents/command-center";
import { runNotionTriage, type NotionTriageResult } from "@/lib/agents/notion-triage";
import { approveScheduledPost, scheduleTask, unscheduleTask } from "@/lib/agents/schedule";
import {
  advanceProject,
  advanceWorkspaceProjects,
  approveProjectPlan,
  cancelProject,
  getMemberProjectDetail,
  getProjectPacket,
  healStuckProjectTasks,
  listAssignedProjects,
  listAssignedProjectsForOwner,
  memberOwnsAsset,
  memberOwnsTask,
  type ProjectPacket,
  createProject,
  deleteProject,
  getProject,
  listProjects,
} from "@/lib/agents/project";
import {
  addWorkstream,
  cancelProposal,
  closeWorkspaceProject,
  createWorkspaceProject,
  deleteWorkstream,
  listWorkstreams,
  proposeWorkstream,
  runWorkstream,
  updateWorkstream,
} from "@/lib/workstreams";
import type { ProjectWorkstream, WorkstreamDelegateKind, WorkstreamStatus } from "@/lib/types";
import {
  addSourcingSource,
  deleteSourcingRequest,
  deleteSourcingSource,
  getSourcingRequest,
  listSourcingRequests,
  listSourcingSources,
  runSourcing,
  updateSourcingSource,
} from "@/lib/sourcing";
import {
  beginNetworkingPlan,
  bookNetworkingBlock,
  buildNetworkingPlan,
  cancelNetworkingBlock,
  closeNetworkingTarget,
  createNetworkingGoal,
  createNetworkingTarget,
  deleteNetworkingGoal,
  deleteNetworkingTarget,
  getNetworkingBackground,
  getNetworkingTarget,
  listNetworkingTargets,
  runNetworkingGoal,
  updateNetworkingGoal,
  updateNetworkingPlan,
} from "@/lib/networking";
import type {
  NetworkingBackground,
  NetworkingGoalCadence,
  NetworkingGoalStatus,
  NetworkingPlan,
  NetworkingTarget,
  SourcingRequest,
  SourcingSource,
} from "@/lib/types";
import { approveAllCampaignPosts, createGrowthCampaign, getCampaignData } from "@/lib/agents/growth";
import {
  addGoal,
  addMemory,
  approveBriefSuggestion,
  deleteGoal,
  deleteMemory,
  dismissBriefSuggestion,
  generateDailyBrief,
  deleteInvestorUpdate,
  generateInvestorUpdate,
  stageBriefAsEmail,
  getExecutiveBundle,
  sendExecutiveMessage,
  getThreadMessages,
  searchThreads,
  newExecutiveThread,
  renameThread,
  deleteThread,
  saveExecutiveMessage,
  deleteSavedMessage,
  togglePinSaved,
  organizeSavedMessages,
  promoteSavedToMemory,
  setGoalStatus,
  setInvestorUpdateArchived,
  startNewExecutiveChat,
  togglePinMemory,
  updateInvestorUpdate,
} from "@/lib/agents/executive";
import type { ExecImage } from "@/lib/ai/executive";
import { computeKpiTrends } from "@/lib/executive/kpis";
import type { BillingState, EntitlementView, KpiTrendSeries } from "@/lib/types";
import { getBillingState, isWorkspaceOwner, openPortal, startCheckout } from "@/lib/billing/service";
import { ALL_FEATURES, getEntitlement, getSeatUsage } from "@/lib/billing/entitlements";
import type { PlanTier } from "@/lib/billing/plans";
import { getTodayData, setDigestCadence, sendMorningDigest } from "@/lib/agents/today";
import {
  advanceWorkspaceDeepDives,
  approveReviewAction,
  dismissReviewAction,
  getCurrentContext,
  getDeepDive,
  getReviewState,
  listDeepDives,
  setDeepDiveCadence,
  startDeepDive,
  startReview,
  type NewDeepDiveSource,
} from "@/lib/agents/deepdive";
import {
  draftGrantPlan,
  getOpportunitiesBundle,
  saveScanner,
  scanNow,
  setOpportunityStatus,
  type ScannerPatch,
} from "@/lib/agents/opportunities";
import { extractDocText, isSupportedDoc, MAX_DOC_BYTES, SUPPORTED_DOC_LABEL } from "@/lib/deepdive/extract";
import { countAttention } from "@/lib/executive/nudges";
import {
  boostPost,
  createPost,
  deletePost as deletePostEngine,
  getPost,
  listPosts,
  markChannelPublished,
  packagePost,
  publishPageChannel,
  scheduleThreadChannel,
  updatePost,
  updateThreadTweets,
} from "@/lib/agents/content";
import type { BoostedLongform } from "@/lib/ai/content";
import {
  createProduct,
  deletePage,
  generateAndSavePage,
  getPage,
  listOrders,
  listPages,
  listProducts,
  setPageStatus,
  updatePage,
} from "@/lib/pages";
import {
  createJob,
  deleteJob,
  draftCandidateEmail,
  draftJob,
  draftScoutOutreach,
  getApplicationResumeUrl,
  scoutForJob,
  getCareersSlug,
  getWorkspaceCompliance,
  listApplications,
  listJobs,
  moveApplicationStage,
  scheduleInterview,
  screenApplication,
  screenJobApplicants,
  setJobStatus,
  setWorkspaceCompliance,
  updateJob,
  type JobInput,
} from "@/lib/talent";
import type { Application, ApplicationStage, EmploymentType, JobPost, ScoutLead } from "@/lib/types";
import type { JobDraft } from "@/lib/ai/job";
import {
  createCampaign,
  createItem,
  deleteCampaign,
  deleteItem,
  draftCampaignPost,
  generateCampaignPosts,
  growthBoostMarketingItem,
  listCampaigns,
  listItems,
  planAndCreateCampaign,
  publishItemNow,
  scheduleItem,
  setItemPosted,
  suggestPostAngles,
  updateCampaign,
  updateItem,
  type CampaignInput,
  type GrowthBoostResult,
  type ItemInput,
} from "@/lib/marketing";
import type { MarketingAngle, MarketingCampaign, MarketingChannel, MarketingItem } from "@/lib/types";
import {
  addSupplier,
  composeRfqText,
  createQuoteRequest,
  deleteQuoteRequest,
  deleteSupplier,
  draftAllRfqs,
  draftRfq,
  listQuoteRequests,
  listSuppliers,
  sourceSuppliers,
  updateQuoteRequest,
  updateSupplier,
} from "@/lib/quotes";
import type { QuoteRequest, QuoteRequestStatus, QuoteSupplier, SupplierContactMethod, SupplierStatus } from "@/lib/types";
import {
  addContact,
  composeOutreachText,
  createOutreachCampaign,
  deleteContact,
  deleteOutreachCampaign,
  addContactsFromDomain,
  campaignScheduleInfo,
  cancelCampaignSchedule,
  draftAllOutreach,
  draftOutreach,
  findContactEmail,
  getHunterCredits,
  listContacts,
  listOutreachCampaigns,
  scheduleCampaignOutreach,
  searchDomainPeople,
  sourceContacts,
  updateContact,
  updateOutreachCampaign,
  verifyContactEmail,
} from "@/lib/outreach";
import type {
  HunterCredits,
  OutreachCampaign,
  OutreachCampaignStatus,
  OutreachContact,
  OutreachContactMethod,
  OutreachDomainPerson,
  OutreachStatus,
} from "@/lib/types";
import {
  createCompany as crmCreateCompany,
  createContact as crmCreateContact,
  createDeal as crmCreateDeal,
  deleteCompany as crmDeleteCompany,
  deleteContact as crmDeleteContact,
  deleteDeal as crmDeleteDeal,
  draftDealFollowup as crmDraftDealFollowup,
  enrichCompanyInfo as crmEnrichCompanyInfo,
  findContactEmailForCrm as crmFindContactEmail,
  getCompany as crmGetCompany,
  getForecast as crmGetForecast,
  importFromHubSpot as crmImportFromHubSpot,
  getContact as crmGetContact,
  getDeal as crmGetDeal,
  listActivities as crmListActivities,
  listCompanies as crmListCompanies,
  listContacts as crmListContacts,
  listDeals as crmListDeals,
  listPipelines as crmListPipelines,
  createPipeline as crmCreatePipeline,
  updatePipeline as crmUpdatePipeline,
  deletePipeline as crmDeletePipeline,
  logActivity as crmLogActivity,
  promoteOutreachContact as crmPromoteOutreach,
  staleDeals as crmStaleDeals,
  updateCompany as crmUpdateCompany,
  updateContact as crmUpdateContact,
  updateDeal as crmUpdateDeal,
} from "@/lib/crm";
import type {
  CrmActivity,
  CrmActivityType,
  CrmCompany,
  CrmContact,
  CrmDeal,
  CrmDealStage,
  CrmForecast,
  CrmPipeline,
  CrmRelationshipType,
  CrmStageKind,
} from "@/lib/types";
import {
  createInvestor as frCreateInvestor,
  createRound as frCreateRound,
  deleteInvestor as frDeleteInvestor,
  deleteRound as frDeleteRound,
  importInvestors as frImportInvestors,
  listInvestors as frListInvestors,
  listRounds as frListRounds,
  updateInvestor as frUpdateInvestor,
  updateRound as frUpdateRound,
} from "@/lib/fundraise";
import type { ImportResult as FrImportResult } from "@/lib/fundraise";
import {
  addIntroPath as frAddIntroPath,
  deleteIntroPath as frDeleteIntroPath,
  draftLinkedInNote as frDraftLinkedInNote,
  listIntroPaths as frListIntroPaths,
  requestIntro as frRequestIntro,
  researchIntroPaths as frResearchIntroPaths,
  scoutFounderEmail as frScoutFounderEmail,
  updateIntroPath as frUpdateIntroPath,
} from "@/lib/fundraise-intros";
import type { FundraiseInvestor, FundraiseIntroPath, FundraiseIntroStatus, FundraiseRound, FundraiseRoundStatus, FundraiseStage } from "@/lib/types";
import type {
  AppState,
  BoardSession,
  BoardroomView,
  BriefKind,
  CampaignData,
  ChannelKind,
  DraftRequest,
  ExecBrief,
  ExecMessage,
  ExecThreadHit,
  TodayData,
  ExecutiveBundle,
  GoalHorizon,
  GoalMetric,
  CompanyContext,
  DeepDiveCadence,
  DeepDive,
  DeepDiveSource,
  GoalStatus,
  InvestorUpdate,
  InvestorUpdateContent,
  MemoryKind,
  UpdateAudience,
  OnboardingInput,
  Opportunity,
  Note,
  NoteProposal,
  OpportunityScanner,
  OpportunityStatus,
  OpportunityType,
  Order,
  Page,
  PageContent,
  PageType,
  PermissionMode,
  PlannedTask,
  Post,
  PostImage,
  Product,
  Project,
  ReplyOpportunity,
  SocialStats,
  XTarget,
  EmailListItem,
  EmailManagerState,
  EmailSettings,
  CommandCenterDoc,
} from "@/lib/types";

function displayName(user: User): string {
  const meta = user.user_metadata as { full_name?: string } | undefined;
  return meta?.full_name || user.email?.split("@")[0] || "You";
}

/** True once the user has completed guided onboarding (tracked in auth metadata). */
function isOnboarded(user: User): boolean {
  const meta = user.user_metadata as { onboarded?: boolean } | undefined;
  return Boolean(meta?.onboarded);
}

/* --------------------------- workspace ----------------------------- */

export async function loadWorkspace(): Promise<AppState | null> {
  if (!isBackendConfigured()) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  try {
    return await loadBundleForUser(user.id, user.email ?? "", displayName(user), isOnboarded(user));
  } catch (e) {
    console.error("[loadWorkspace] failed:", e instanceof Error ? e.message : e);
    throw e;
  }
}

export async function saveWorkspace(state: AppState): Promise<{ ok: boolean; error?: string }> {
  if (!isBackendConfigured()) return { ok: false, error: "Backend not configured" };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated" };
  try {
    await saveBundleForUser(user.id, state);
    // Completing the last task of a phase must progress/close its project.
    // CRITICAL: server actions from one tab run sequentially, so this MUST NOT
    // block the response — materializing a phase can take a minute of AI
    // drafting, and awaiting it here froze the whole app. after() runs it once
    // the response is sent; the atomic claim in advanceProject makes concurrent
    // triggers (save, projects page, cron) safe.
    const ws = await workspaceIdForUser(user.id);
    if (ws) after(() => advanceWorkspaceProjects(ws).catch(() => ({ advanced: 0 })));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed" };
  }
}

export async function resetWorkspace(): Promise<AppState | null> {
  if (!isBackendConfigured()) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  return resetBundleForUser(user.id, user.email ?? "", displayName(user), isOnboarded(user));
}

/* ------------------------ integrations (Phase 3) ------------------- */

export async function disconnectIntegrationAction(
  integrationId: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  // Operator Lite: a member only ever disconnects their OWN connection.
  const { scopeUserId } = await getViewer(user.id, ws);
  await clearIntegration(ws, integrationId, scopeUserId);
  return { ok: true };
}

export async function setIntegrationModeAction(
  integrationId: string,
  mode: PermissionMode,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  const { scopeUserId } = await getViewer(user.id, ws);
  await setIntegrationPermissionMode(ws, integrationId, mode, scopeUserId);
  return { ok: true };
}

/** Stripe connects via a server-side secret key (no OAuth). Validates + marks connected. */
export async function connectStripeAction(): Promise<{ ok: boolean; account?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const provider = providerByKey("stripe");
  if (!provider || !isProviderConfigured(provider)) {
    return { ok: false, error: "STRIPE_SECRET_KEY is not configured on the server." };
  }
  const account = await getStripeAccount(process.env.STRIPE_SECRET_KEY ?? "");
  if (!account) return { ok: false, error: "Stripe key appears invalid." };
  await markApiKeyConnected(ws, provider, account);
  return { ok: true, account };
}

/**
 * Connect HubSpot with a private-app access token (`pat-…`). The simplest path
 * for a single company connecting its OWN CRM — no developer app, no OAuth. The
 * token is validated against the live API, then stored encrypted exactly like
 * an OAuth access token (connected=true, no refresh), so everything downstream
 * — snapshot, KPIs, CRM Radar, timeline logging — works unchanged.
 */
export async function connectHubSpotTokenAction(
  token: string,
): Promise<{ ok: boolean; account?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const provider = providerByKey("hubspot");
  if (!provider) return { ok: false, error: "HubSpot provider not found." };

  const clean = token.trim();
  if (!clean) return { ok: false, error: "Paste your private app token first." };

  const check = await hsValidateToken(clean);
  if (!check.ok) return { ok: false, error: check.error ?? "That token didn’t work." };

  await storeProviderTokens(ws, provider, { access: clean }, check.account);
  // Surface value immediately: scan the CRM for follow-ups after we respond.
  after(() => runCrmRadar(ws).catch(() => null));
  return { ok: true, account: check.account ?? "HubSpot account" };
}

/** Approve + execute a task for real (server-side provider calls). */
/** Save a user's edits to a task's deliverable document (grant narrative, etc.). */
export async function updateTaskAssetAction(
  assetId: string,
  content: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const r = await updateTaskAssetContent(ws, assetId, content);
  return r.ok ? { ok: true } : { ok: false, error: "Couldn't save the edit." };
}

/**
 * Persist a task removal IMMEDIATELY (delete / reject / archive), so it survives
 * a refresh and can't be reverted by a background reload — the board's debounced
 * bundle-save was dropping these for agent-created (CRM Radar) cards. The store
 * still updates optimistically; these run alongside it for durability.
 */
export async function deleteTaskAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    await deleteTaskForUser(ws, id);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function rejectTaskAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    await rejectTaskForUser(ws, id);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function setTaskArchivedAction(id: string, archived: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    await setTaskArchivedForUser(ws, id, archived);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * The reliable OFF switch for a background agent — a single targeted UPDATE that
 * bypasses the whole-workspace bundle save (which fails once a runaway agent has
 * produced thousands of tasks). Lets the founder always stop an agent.
 */
export async function setAgentBackgroundAction(agentId: string, enabled: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    await setAgentBackgroundForUser(ws, agentId, enabled);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Bulk-delete tasks by id (targeted + chunked). Clears a runaway backlog without
 *  the doomed whole-bundle save. Returns how many were actually removed. */
export async function bulkDeleteTasksAction(ids: string[]): Promise<{ ok: boolean; count: number }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, count: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, count: 0 };
  try {
    const count = await bulkDeleteTasksForUser(ws, ids);
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0 };
  }
}

/** Bulk archive/unarchive tasks by id (targeted + chunked). Returns the count. */
export async function bulkArchiveTasksAction(
  ids: string[],
  archived = true,
): Promise<{ ok: boolean; count: number }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, count: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, count: 0 };
  try {
    const count = await bulkSetTasksArchivedForUser(ws, ids, archived);
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0 };
  }
}

/* --------------------------------- notes -------------------------------- */

export async function listNotesAction(): Promise<Note[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await listNotesForUser(ws, scopeUserId);
  } catch {
    return [];
  }
}

export async function createNoteAction(): Promise<Note | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await createNoteForUser(ws, scopeUserId);
  } catch {
    return null;
  }
}

export async function updateNoteAction(
  id: string,
  patch: { title?: string; content?: string },
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    await updateNoteForUser(ws, id, patch, scopeUserId);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function deleteNoteAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    await deleteNoteForUser(ws, id, scopeUserId);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Hand a note to the Executive → a proposal (project OR tasks) to approve. */
export async function analyzeNoteAction(
  id: string,
): Promise<{ ok: boolean; proposal?: NoteProposal; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const note = await getNoteForUser(ws, id);
  if (!note) return { ok: false, error: "Note not found." };
  try {
    const proposal = await analyzeNote(ws, note);
    return { ok: true, proposal };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't analyze the note." };
  }
}

/** Approve a proposal → create the project/tasks; mark the note actioned. */
export async function actionNoteAction(
  id: string,
  proposal: NoteProposal,
): Promise<{ ok: boolean; kind?: NoteProposal["kind"]; projectId?: string; taskCount?: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const note = await getNoteForUser(ws, id);
  if (!note) return { ok: false, error: "Note not found." };
  try {
    return await actionNote(ws, note, proposal);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't action the note." };
  }
}

export async function runTaskExecutionAction(
  taskId: string,
): Promise<{ ok: boolean; summary?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return runTaskExecution(ws, taskId, { name: displayName(user), email: user.email ?? "" });
}

/** Approve a task now but queue it to auto-execute at `whenISO` (auto-publish).
 *  `label` is a human-readable time (formatted in the user's tz) for the log. */
export async function scheduleTaskAction(
  taskId: string,
  whenISO: string,
  label?: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return scheduleTask(ws, taskId, whenISO, { name: displayName(user) }, label);
}

/** Cancel a scheduled task, returning it to the board for review. */
export async function unscheduleTaskAction(
  taskId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return unscheduleTask(ws, taskId, { name: displayName(user) });
}

/* -------------------------- post images (media) -------------------------- */

/** Images attached to a task/post. */
export async function getPostImagesAction(taskId: string): Promise<PostImage[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listMediaForTask(ws, taskId);
}

/** Upload an image file and attach it to a task. */
export async function uploadPostImageAction(
  taskId: string | null,
  formData: FormData,
): Promise<{ ok: boolean; image?: PostImage; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file provided." };
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: "Unsupported image type — use PNG, JPEG, WebP, or GIF." };
  }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Image is too large (max 10 MB)." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const { path, publicUrl } = await uploadImageBytes(ws, randomUUID(), bytes, file.type);
    const image = await insertMedia({
      workspaceId: ws,
      taskId,
      source: "upload",
      storagePath: path,
      publicUrl,
      mimeType: file.type,
      byteSize: file.size,
      altText: file.name.replace(/\.[^.]+$/, "").slice(0, 200),
    });
    return { ok: true, image };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/** Search the stock library (Pexels). `configured` is false until a key is set. */
export async function searchStockAction(
  query: string,
): Promise<{ ok: boolean; images: StockImage[]; configured: boolean }> {
  const user = await getCurrentUser();
  const configured = stockConfigured();
  if (!user) return { ok: false, images: [], configured };
  const images = await searchStockImages(query);
  return { ok: true, images, configured };
}

/** Save a chosen stock image into our storage and attach it to a task. */
export async function attachStockImageAction(
  taskId: string | null,
  stock: { url: string; alt: string; width: number; height: number; attribution: string },
): Promise<{ ok: boolean; image?: PostImage; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const res = await fetch(stock.url);
    if (!res.ok) return { ok: false, error: "Couldn't fetch that stock image." };
    const mime = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    if (!IMAGE_MIME_TYPES.includes(mime)) return { ok: false, error: "Unsupported image type." };
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: "Image is too large (max 10 MB)." };
    const { path, publicUrl } = await uploadImageBytes(ws, randomUUID(), bytes, mime);
    const image = await insertMedia({
      workspaceId: ws,
      taskId,
      source: "stock",
      storagePath: path,
      publicUrl,
      mimeType: mime,
      byteSize: bytes.length,
      altText: stock.alt.slice(0, 200),
      width: stock.width,
      height: stock.height,
      attribution: stock.attribution,
    });
    return { ok: true, image };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't attach that image." };
  }
}

/** Remove an attached image (deletes the row + the stored binary). */
export async function removePostImageAction(
  mediaId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const row = await getMediaRow(ws, mediaId);
  if (!row) return { ok: false, error: "Image not found." };
  await deleteMediaRow(mediaId);
  await deleteImageAt(row.storage_path);
  return { ok: true };
}

/* ------------------------------- projects -------------------------------- */

/** Have a leadership agent plan a project from a goal (awaits plan approval). */
export async function createProjectAction(
  goal: string,
  ownerKind: "manager" | "executive",
): Promise<{ ok: boolean; projectId?: string; title?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  // Operator Lite: members work on projects assigned to them; the owner spins up
  // new workspace projects.
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can start new projects." };
  return createProject(ws, goal, ownerKind);
}

/** Approve a project's plan and kick off phase 1. */
export async function approveProjectPlanAction(
  projectId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return approveProjectPlan(ws, projectId, { name: displayName(user) });
}

/** Nudge a project to advance if its current phase is complete. */
export async function advanceProjectAction(
  projectId: string,
): Promise<{ ok: boolean; advanced?: boolean; status?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const r = await advanceProject(ws, projectId);
  return { ok: true, advanced: r.advanced, status: r.status };
}

/** Assemble a project's deliverables into an export packet (grant application
 *  bundle, etc.) — the user downloads and submits it themselves. */
export async function getProjectPacketAction(projectId: string): Promise<ProjectPacket | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getProjectPacket(ws, projectId);
  } catch {
    return null;
  }
}

/** Auto-advance every active project whose current phase is fully done. Called
 *  when the Projects page loads so completed phases progress without the cron. */
export async function advanceMyProjectsAction(): Promise<{ ok: boolean; advanced: number; healed?: number }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, advanced: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, advanced: 0 };
  try {
    // Revive any task wedged mid-execution (e.g. a server restart killed the
    // run) so it returns to the board, THEN advance completed phases.
    const healed = await healStuckProjectTasks(ws).catch(() => ({ healed: 0 }));
    const r = await advanceWorkspaceProjects(ws);
    return { ok: true, advanced: r.advanced, healed: healed.healed };
  } catch {
    return { ok: false, advanced: 0 };
  }
}

export async function cancelProjectAction(
  projectId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return cancelProject(ws, projectId, { name: displayName(user) });
}

/** Delete a project and discard its work (tasks, queued posts, draft pages). */
export async function deleteProjectAction(
  projectId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return deleteProject(ws, projectId, { name: displayName(user) });
}

export async function getProjectsAction(): Promise<Project[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  // Operator Lite: a member sees only the projects assigned to them.
  if ((await getViewer(user.id, ws)).isMember) return listAssignedProjects(ws, user.id);
  return listProjects(ws);
}

export async function getProjectAction(projectId: string): Promise<Project | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  // Members can only open a project assigned to them.
  if ((await getViewer(user.id, ws)).isMember) {
    const mine = await listAssignedProjects(ws, user.id);
    return mine.find((p) => p.id === projectId) ?? null;
  }
  return getProject(ws, projectId);
}

/* ----------------------- owner-led projects (workstreams) ---------------- */

/** Start an owner-led project — the founder drives it; agents assist per-branch. */
export async function createWorkspaceProjectAction(input: {
  title: string;
  goal?: string;
}): Promise<{ ok: boolean; projectId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can start new projects." };
  return createWorkspaceProject(ws, input);
}

/** The directions (workstreams) under an owner-led project. */
export async function listWorkstreamsAction(projectId: string): Promise<ProjectWorkstream[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listWorkstreams(ws, projectId);
}

export async function addWorkstreamAction(
  projectId: string,
  input: { title: string; notes?: string },
): Promise<{ ok: boolean; workstream?: ProjectWorkstream; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can edit this project." };
  return addWorkstream(ws, projectId, input);
}

export async function updateWorkstreamAction(
  id: string,
  patch: { title?: string; notes?: string; status?: WorkstreamStatus },
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can edit this project." };
  return updateWorkstream(ws, id, patch);
}

export async function deleteWorkstreamAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can edit this project." };
  return deleteWorkstream(ws, id);
}

/** Ask the Executive to propose an approach for a branch (propose-first; nothing runs). */
export async function proposeWorkstreamAction(
  id: string,
  kind: WorkstreamDelegateKind,
): Promise<{ ok: boolean; workstream?: ProjectWorkstream; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can delegate." };
  return proposeWorkstream(ws, id, kind);
}

/** Discard a pending proposal — back to the owner driving the branch. */
export async function cancelProposalAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can delegate." };
  return cancelProposal(ws, id);
}

/** Approve a proposal and run it — sources/drafts/researches, writes findings back. */
export async function runWorkstreamAction(
  id: string,
): Promise<{ ok: boolean; summary?: string; href?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can delegate." };
  return runWorkstream(ws, id);
}

/** Close an owner-led project, recording the chosen direction + outcome. */
export async function closeWorkspaceProjectAction(
  projectId: string,
  input: { chosenWorkstreamId?: string; outcome?: string },
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Only the workspace owner can close this project." };
  return closeWorkspaceProject(ws, projectId, input);
}

/* ------------------------------ networking ------------------------------ */
// Owner-only: Networking stages owner-plane email drafts + reads the workspace CRM.

async function networkingWs(): Promise<{ ws: string } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { error: "Only the workspace owner can use Networking." };
  return { ws };
}

export async function listNetworkingTargetsAction(): Promise<NetworkingTarget[]> {
  const r = await networkingWs();
  if ("error" in r) return [];
  return listNetworkingTargets(r.ws);
}

export async function getNetworkingTargetAction(id: string): Promise<NetworkingTarget | null> {
  const r = await networkingWs();
  if ("error" in r) return null;
  return getNetworkingTarget(r.ws, id);
}

export async function createNetworkingTargetAction(input: { who: string; context: string }) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return createNetworkingTarget(r.ws, input);
}

/** Research the target and draft (or redraft) the networking plan. `direction` steers a regenerate. */
export async function buildNetworkingPlanAction(id: string, direction?: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return buildNetworkingPlan(r.ws, id, direction);
}

/** Save founder edits to the plan (editable drafts / tweaks) before beginning it. */
export async function updateNetworkingPlanAction(id: string, plan: NetworkingPlan) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return updateNetworkingPlan(r.ws, id, plan);
}

/** Begin the plan — stage its friendly intros into the Email Manager to approve + send. */
export async function beginNetworkingPlanAction(id: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return beginNetworkingPlan(r.ws, id);
}

export async function closeNetworkingTargetAction(id: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return closeNetworkingTarget(r.ws, id);
}

export async function deleteNetworkingTargetAction(id: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return deleteNetworkingTarget(r.ws, id);
}

/* --- Networking background: standing goals + the daily calendar hour --- */

export async function getNetworkingBackgroundAction(): Promise<NetworkingBackground> {
  const r = await networkingWs();
  if ("error" in r) return { goals: [], blockBooked: false };
  return getNetworkingBackground(r.ws);
}

export async function createNetworkingGoalAction(goal: string, cadence: NetworkingGoalCadence) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return createNetworkingGoal(r.ws, { goal, cadence });
}

export async function updateNetworkingGoalAction(
  id: string,
  patch: { status?: NetworkingGoalStatus; cadence?: NetworkingGoalCadence },
) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return updateNetworkingGoal(r.ws, id, patch);
}

export async function deleteNetworkingGoalAction(id: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return deleteNetworkingGoal(r.ws, id);
}

/** Work a goal on demand (find the next 1-2 people + draft their plans). */
export async function runNetworkingGoalAction(id: string) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, created: 0, error: r.error };
  return runNetworkingGoal(r.ws, id);
}

export async function bookNetworkingBlockAction(hour?: number) {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return bookNetworkingBlock(r.ws, hour ?? 9);
}

export async function cancelNetworkingBlockAction() {
  const r = await networkingWs();
  if ("error" in r) return { ok: false as const, error: r.error };
  return cancelNetworkingBlock(r.ws);
}

/* ------------------------------- sourcing -------------------------------- */

/** Run a "source me a ___" request — shops the web + returns a reasoned best buy. */
export async function runSourcingAction(
  query: string,
): Promise<{ ok: boolean; request?: SourcingRequest; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return runSourcing(ws, query);
}

export async function listSourcingRequestsAction(): Promise<SourcingRequest[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listSourcingRequests(ws);
}

export async function getSourcingRequestAction(id: string): Promise<SourcingRequest | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getSourcingRequest(ws, id);
}

export async function deleteSourcingRequestAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return deleteSourcingRequest(ws, id);
}

export async function listSourcingSourcesAction(): Promise<SourcingSource[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listSourcingSources(ws);
}

export async function addSourcingSourceAction(input: {
  label: string;
  site: string;
  note?: string;
}): Promise<{ ok: boolean; source?: SourcingSource; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return addSourcingSource(ws, input);
}

export async function updateSourcingSourceAction(
  id: string,
  patch: { label?: string; site?: string; note?: string; enabled?: boolean },
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return updateSourcingSource(ws, id, patch);
}

export async function deleteSourcingSourceAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteSourcingSource(ws, id);
}

/* --------------------------- growth campaigns ---------------------------- */

/** Plan + create an Executive-run follower-growth campaign (awaits plan approval). */
export async function createGrowthCampaignAction(input: {
  goal: string;
  weeks: number;
  followerGoalPerWeek: number;
}): Promise<{ ok: boolean; projectId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return createGrowthCampaign(ws, input);
}

/** Follower trend + scheduled posts for a campaign's drawer. */
export async function getCampaignDataAction(projectId: string): Promise<CampaignData> {
  const user = await getCurrentUser();
  if (!user) return { followers: [], posts: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { followers: [], posts: [] };
  return getCampaignData(ws, projectId);
}

/** Approve a single scheduled post, keeping its schedule (auto-publishes on time). */
export async function approveScheduledPostAction(
  taskId: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return approveScheduledPost(ws, taskId, { name: displayName(user) });
}

/** Approve every pending scheduled post in a campaign at once. */
export async function approveAllCampaignPostsAction(
  projectId: string,
): Promise<{ ok: boolean; approved?: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const r = await approveAllCampaignPosts(ws, projectId, { name: displayName(user) });
  return { ok: true, approved: r.approved };
}

/* ---------------------------- content engine ----------------------------- */

/** Create a longform master — generate from a topic, or seed from a title/paste. */
export async function createPostAction(input: {
  topic?: string;
  angle?: string;
  title?: string;
  dek?: string;
  body_md?: string;
  generate?: boolean;
}): Promise<{ ok: boolean; postId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return createPost(ws, input);
}

export async function getPostsAction(): Promise<Post[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listPosts(ws);
}

export async function getPostAction(postId: string): Promise<Post | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getPost(ws, postId);
}

export async function updatePostAction(
  postId: string,
  patch: { title?: string; dek?: string; body_md?: string; hero_image_url?: string | null; boosted?: boolean },
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return updatePost(ws, postId, patch);
}

/** Growth-marketer viral rewrite of the master (advisory — returned, not saved). */
export async function boostPostAction(
  postId: string,
): Promise<{ ok: boolean; boosted?: BoostedLongform; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const boosted = await boostPost(ws, postId);
    return { ok: true, boosted };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't boost the post." };
  }
}

export async function packagePostAction(
  postId: string,
  channels: ChannelKind[],
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return packagePost(ws, postId, channels);
}

export async function publishPageChannelAction(
  postId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return publishPageChannel(ws, postId);
}

/** Persist edited X-thread tweets before scheduling. */
export async function updateThreadTweetsAction(
  postId: string,
  tweets: string[],
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return updateThreadTweets(ws, postId, tweets);
}

export async function scheduleThreadChannelAction(
  postId: string,
  whenISO?: string,
): Promise<{ ok: boolean; scheduledAt?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return scheduleThreadChannel(ws, postId, { whenISO });
}

export async function markChannelPublishedAction(
  postId: string,
  channel: ChannelKind,
  url?: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return markChannelPublished(ws, postId, channel, url);
}

export async function deletePostAction(postId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deletePostEngine(ws, postId);
}

/* --------------------------- executive office ---------------------------- */

export async function getExecutiveBundleAction(): Promise<ExecutiveBundle | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getExecutiveBundle(ws);
}

/** Count of things needing the founder's attention (for the sidebar badge). */
export async function getExecutiveAttentionAction(): Promise<number> {
  const user = await getCurrentUser();
  if (!user) return 0;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return 0;
  return countAttention(ws);
}

/** Generate a stakeholder update for an audience (on-demand). `direction` lets the
 *  founder steer it — especially the weekly team email. */
export async function generateInvestorUpdateAction(
  audience: UpdateAudience = "investor",
  direction?: string,
): Promise<{
  ok: boolean;
  update?: InvestorUpdate;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return generateInvestorUpdate(ws, audience, direction);
}

/** Drop a stakeholder update into the Email Manager outbound queue to edit + send. */
export async function sendBriefToEmailManagerAction(
  id: string,
): Promise<{ ok: boolean; draftId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return stageBriefAsEmail(ws, id);
}

/** Save founder edits to an investor update (content + optional hero image). */
export async function updateInvestorUpdateAction(
  id: string,
  content: InvestorUpdateContent,
): Promise<{ ok: boolean; update?: InvestorUpdate; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return updateInvestorUpdate(ws, id, content);
}

/** Archive or unarchive an investor update. */
export async function archiveInvestorUpdateAction(
  id: string,
  archived: boolean,
): Promise<{ ok: boolean; update?: InvestorUpdate; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return setInvestorUpdateArchived(ws, id, archived);
}

/** Permanently delete an investor update. */
export async function deleteInvestorUpdateAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteInvestorUpdate(ws, id);
}

/* ------------------------------ Deep Dive ------------------------------- */

/** Start a Deep Dive: extract text from uploaded docs + pasted notes, then queue it. */
export async function startDeepDiveAction(
  formData: FormData,
): Promise<{ ok: boolean; deepDive?: DeepDive; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };

  const title = String(formData.get("title") ?? "");
  const sources: NewDeepDiveSource[] = [];

  const pasted = String(formData.get("text") ?? "").trim();
  if (pasted) sources.push({ kind: "text", title: "Pasted notes", text: pasted });

  const files = formData.getAll("files").filter((f): f is File => f instanceof File);
  for (const file of files) {
    if (file.size === 0) continue;
    if (!isSupportedDoc(file.type, file.name)) {
      return { ok: false, error: `"${file.name}" isn't a supported file — use ${SUPPORTED_DOC_LABEL}.` };
    }
    if (file.size > MAX_DOC_BYTES) {
      return { ok: false, error: `"${file.name}" is too large (max 20 MB).` };
    }
    try {
      const bytes = Buffer.from(await file.arrayBuffer());
      const text = await extractDocText(file.name, file.type, bytes);
      if (text.trim()) sources.push({ kind: "upload", title: file.name, text });
    } catch {
      return { ok: false, error: `Couldn't read "${file.name}". It may be scanned, encrypted, or corrupt.` };
    }
  }

  return startDeepDive(ws, title, sources);
}

export async function listDeepDivesAction(): Promise<DeepDive[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  return listDeepDives(ws);
}

export async function getDeepDiveAction(
  id: string,
): Promise<{ deepDive: DeepDive; sources: DeepDiveSource[] } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getDeepDive(ws, id);
}

export async function getCompanyContextAction(): Promise<CompanyContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getCurrentContext(ws);
}

/** Nudge in-progress Deep Dives forward one step (the UI polls this while a run is active,
 *  so it makes progress even without the cron — e.g. in local dev). */
export async function pokeDeepDiveAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return;
  await advanceWorkspaceDeepDives(ws);
}

/* ---------------- Deep Dive: weekly Operating Review -------------------- */

/** Run a weekly Operating Review now (on-demand), or return the one already in flight. */
export async function startReviewAction(): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const res = await startReview(ws);
  // Kick the worker immediately so the run makes progress without waiting for cron.
  await advanceWorkspaceDeepDives(ws).catch(() => {});
  return { ok: res.ok, error: res.error };
}

/** Everything the Reviews tab renders: the in-flight run, the archive, and the cadence. */
export async function getReviewStateAction() {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  return getReviewState(ws);
}

export async function approveReviewActionAction(
  reviewId: string,
  actionId: string,
): Promise<{ ok: boolean; href?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return approveReviewAction(ws, reviewId, actionId);
}

export async function dismissReviewActionAction(
  reviewId: string,
  actionId: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return dismissReviewAction(ws, reviewId, actionId);
}

export async function setDeepDiveCadenceAction(cadence: DeepDiveCadence): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return setDeepDiveCadence(ws, cadence);
}

/** Generate a fresh executive brief (daily snapshot or weekly review). */
export async function generateBriefAction(
  kind: BriefKind = "daily",
): Promise<{ ok: boolean; brief?: ExecBrief; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return generateDailyBrief(ws, kind);
}

/** Approve a brief suggestion — create the project/campaign/task it proposes. */
export async function approveBriefSuggestionAction(
  briefId: string,
  suggestionId: string,
): Promise<{ ok: boolean; href?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return approveBriefSuggestion(ws, briefId, suggestionId);
}

/** Dismiss a brief suggestion. */
export async function dismissBriefSuggestionAction(
  briefId: string,
  suggestionId: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return dismissBriefSuggestion(ws, briefId, suggestionId);
}

/** Start a fresh Executive conversation (archives the current one). */
export async function getTodayDataAction(): Promise<TodayData | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await getTodayData(ws, displayName(user), scopeUserId);
  } catch {
    return null;
  }
}

export async function setDigestCadenceAction(cadence: "off" | "daily"): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  // The morning digest is the owner's (it's keyed to the business brief).
  if ((await getViewer(user.id, ws)).isMember) return { ok: false };
  return setDigestCadence(ws, cadence);
}

export async function sendMorningDigestNowAction(): Promise<{ ok: boolean; slack: boolean; email: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, slack: false, email: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, slack: false, email: false };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, slack: false, email: false };
  try {
    return await sendMorningDigest(ws);
  } catch {
    return { ok: false, slack: false, email: false };
  }
}

export async function startNewExecutiveChatAction(): Promise<{ ok: boolean; threadId?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return startNewExecutiveChat(ws);
}

export async function newExecutiveThreadAction(): Promise<{ id: string } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await newExecutiveThread(ws);
  } catch {
    return null;
  }
}

export async function getThreadMessagesAction(threadId: string): Promise<ExecMessage[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await getThreadMessages(ws, threadId);
  } catch {
    return [];
  }
}

export async function searchThreadsAction(query: string): Promise<ExecThreadHit[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await searchThreads(ws, query);
  } catch {
    return [];
  }
}

export async function renameThreadAction(id: string, title: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return renameThread(ws, id, title);
}

export async function deleteThreadAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteThread(ws, id);
}

/** Talk to the Executive Agent — a tool-using reply grounded in live business data. */
export async function sendExecutiveMessageAction(
  text: string,
  threadId?: string,
  image?: ExecImage,
): Promise<{ ok: boolean; reply?: ExecMessage; threadId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return sendExecutiveMessage(ws, text, threadId, image ? [image] : undefined);
}

/* ------------------------------- Billing -------------------------------- */

/** The workspace's subscription state + the tiers to render on /billing. */
export async function getBillingStateAction(): Promise<BillingState | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getBillingState(ws);
  } catch {
    return null;
  }
}

/** Start a subscription — returns a Stripe Checkout URL to redirect to. Owner-only. */
export async function startSubscriptionCheckoutAction(
  tier: PlanTier,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!(await isWorkspaceOwner(ws, user.id))) {
    return { ok: false, error: "Only the workspace owner can manage billing." };
  }
  return startCheckout(ws, tier, { email: user.email ?? "", name: displayName(user) });
}

/** What the current workspace can use — drives client-side gates + the trial banner. */
export async function getEntitlementAction(): Promise<EntitlementView | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    const e = await getEntitlement(ws);
    const can: Record<string, boolean> = {};
    for (const f of ALL_FEATURES) can[f] = e.canUse(f);
    return { effectiveTier: e.effectiveTier, enforced: e.enforced, trialing: e.trialing, trialEndsAt: e.trialEndsAt, can };
  } catch {
    return null;
  }
}

/** Open the Stripe Billing Portal (manage / cancel). Owner-only. */
export async function openBillingPortalAction(): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!(await isWorkspaceOwner(ws, user.id))) {
    return { ok: false, error: "Only the workspace owner can manage billing." };
  }
  return openPortal(ws);
}

/** KPI trend series (revenue / followers / shipped over recent weeks) for the
 *  Executive Office sparklines. */
export async function getKpiTrendsAction(): Promise<KpiTrendSeries[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await computeKpiTrends(ws);
  } catch {
    return [];
  }
}

/** Extract plain text from an uploaded document (PDF / .docx / text) so the founder
 *  can attach it in the Executive chat. Reuses the Deep Dive parse stack. */
export async function extractAttachmentTextAction(
  base64: string,
  filename: string,
  mime: string,
): Promise<{ ok: boolean; text?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  try {
    if (!isSupportedDoc(mime, filename)) return { ok: false, error: "Unsupported file type." };
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length) return { ok: false, error: "That file came through empty." };
    if (bytes.length > MAX_DOC_BYTES) return { ok: false, error: "That file is too large (max 20 MB)." };
    const text = await extractDocText(filename, mime, bytes);
    if (!text.trim()) return { ok: false, error: "Couldn't find any readable text in that document." };
    return { ok: true, text: text.slice(0, 30_000) };
  } catch (e) {
    console.error("[extractAttachment] failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "Couldn't read that document." };
  }
}

export async function addGoalAction(input: {
  title: string;
  detail?: string;
  metric?: string;
  target?: string;
  horizon?: GoalHorizon;
  metric_key?: GoalMetric | null;
  target_number?: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return addGoal(ws, input);
}

export async function setGoalStatusAction(id: string, status: GoalStatus): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return setGoalStatus(ws, id, status);
}

export async function deleteGoalAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteGoal(ws, id);
}

export async function addMemoryAction(content: string, kind?: MemoryKind): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return addMemory(ws, content, kind);
}

export async function togglePinMemoryAction(id: string, pinned: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return togglePinMemory(ws, id, pinned);
}

export async function deleteMemoryAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteMemory(ws, id);
}

export async function saveExecutiveMessageAction(input: {
  messageId?: string | null;
  role: "user" | "assistant";
  content: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return saveExecutiveMessage(ws, input);
}

export async function deleteSavedMessageAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return deleteSavedMessage(ws, id);
}

export async function togglePinSavedAction(id: string, pinned: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return togglePinSaved(ws, id, pinned);
}

export async function organizeSavedMessagesAction(): Promise<{ ok: boolean; organized: number }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, organized: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, organized: 0 };
  try {
    return await organizeSavedMessages(ws);
  } catch {
    return { ok: false, organized: 0 };
  }
}

export async function promoteSavedToMemoryAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return promoteSavedToMemory(ws, id);
}

/* --------------------------- pages & commerce ---------------------------- */

export async function getPagesAction(): Promise<Page[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  return ws ? listPages(ws) : [];
}

export async function generatePageAction(input: {
  offer: string;
  pageType?: PageType;
  productId?: string | null;
  projectId?: string | null;
}): Promise<{ ok: boolean; page?: Page; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!input.offer.trim()) return { ok: false, error: "Describe what the page is for." };
  return generateAndSavePage(ws, {
    offer: input.offer.trim(),
    pageType: input.pageType,
    productId: input.productId ?? null,
    projectId: input.projectId ?? null,
  });
}

export async function publishPageAction(pageId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return setPageStatus(ws, pageId, "published");
}

export async function unpublishPageAction(pageId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return setPageStatus(ws, pageId, "draft");
}

export async function attachProductToPageAction(
  pageId: string,
  productId: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return updatePage(ws, pageId, { product_id: productId });
}

export async function deletePageAction(pageId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return deletePage(ws, pageId);
}

export async function getProductsAction(): Promise<Product[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  return ws ? listProducts(ws) : [];
}

export async function createProductAction(input: {
  name: string;
  price_cents: number;
  description?: string;
  currency?: string;
}): Promise<{ ok: boolean; product?: Product; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!input.name.trim()) return { ok: false, error: "Give the product a name." };
  const product = await createProduct(ws, {
    name: input.name.trim(),
    price_cents: input.price_cents,
    description: input.description,
    currency: input.currency,
  });
  return { ok: true, product };
}

export async function getOrdersAction(): Promise<Order[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  return ws ? listOrders(ws) : [];
}

export async function getPageAction(pageId: string): Promise<Page | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  return ws ? getPage(ws, pageId) : null;
}

/** Persist editor changes to a page (title, content, attached product). */
export async function updatePageAction(
  pageId: string,
  patch: { title?: string; content?: PageContent; product_id?: string | null },
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return updatePage(ws, pageId, patch);
}

/** Upload an image for a page (logo/hero/section); returns its stored URL. */
export async function uploadPageImageAction(
  formData: FormData,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file provided." };
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: "Unsupported image type — use PNG, JPEG, WebP, or GIF." };
  }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Image is too large (max 10 MB)." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const { publicUrl } = await uploadImageBytes(ws, randomUUID(), bytes, file.type);
    return { ok: true, url: publicUrl };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/** Re-host a chosen stock image into our storage for a page; returns its URL. */
export async function attachStockToPageAction(
  stockUrl: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const res = await fetch(stockUrl);
    if (!res.ok) return { ok: false, error: "Couldn't fetch that image." };
    const mime = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    if (!IMAGE_MIME_TYPES.includes(mime)) return { ok: false, error: "Unsupported image type." };
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: "Image is too large (max 10 MB)." };
    const { publicUrl } = await uploadImageBytes(ws, randomUUID(), bytes, mime);
    return { ok: true, url: publicUrl };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't attach that image." };
  }
}

/* ------------------------------ X voice --------------------------------- */

export async function getXStyleAction(): Promise<{ profile: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { profile: null };
  const ws = await workspaceIdForUser(user.id);
  return { profile: ws ? await getXStyleProfile(ws) : null };
}

/** Learn the owner's voice from their connected X account's recent tweets. */
export async function learnXStyleFromXAction(): Promise<{
  ok: boolean;
  profile?: string;
  count?: number;
  needsPaste?: boolean;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const token = await getValidAccessToken(ws, "X (Twitter)");
  if (!token) return { ok: false, needsPaste: true, error: "X isn't connected." };
  const tweets = await getUserTweets(token, 40);
  if (tweets.length < 5) {
    return { ok: false, needsPaste: true, error: `Only found ${tweets.length} usable tweets.` };
  }
  try {
    const profile = await analyzeTweetStyle(tweets);
    await setXStyleProfile(ws, profile);
    return { ok: true, profile, count: tweets.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't analyze your style." };
  }
}

/** Learn the owner's voice from pasted example tweets. */
export async function learnXStyleFromTextAction(
  text: string,
): Promise<{ ok: boolean; profile?: string; count?: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const samples = parseTweets(text);
  if (samples.length < 3) return { ok: false, error: "Paste at least 3 example tweets." };
  try {
    const profile = await analyzeTweetStyle(samples);
    await setXStyleProfile(ws, profile);
    return { ok: true, profile, count: samples.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't analyze your style." };
  }
}

/** Save an edited style profile (or clear it when empty). */
export async function saveXStyleAction(profile: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  await setXStyleProfile(ws, profile.trim() ? profile.trim().slice(0, 4000) : null);
  return { ok: true };
}

/** Preview: parse a pasted list + clean each tweet in the owner's voice. */
export async function bulkPreviewTweetsAction(
  text: string,
): Promise<{ ok: boolean; tweets?: string[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const raw = parseTweets(text);
  if (!raw.length) return { ok: false, error: "Paste at least one tweet." };
  try {
    const { brief } = await getPlanningContext(ws);
    const style = await getXStyleProfile(ws);
    const tweets = await cleanUpTweets(raw, {
      company: brief.company_name,
      voiceRules: brief.voice_rules,
      styleProfile: style,
    });
    return { ok: true, tweets };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't clean up the tweets." };
  }
}

/** Growth Marketer: suggest 3 more-engaging/viral takes on one tweet (advisory). */
export async function growthBoostTweetAction(
  tweet: string,
): Promise<{ ok: boolean; suggestions?: { boosted: string; note: string }[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!tweet.trim()) return { ok: false, error: "Nothing to boost." };
  try {
    const { brief } = await getPlanningContext(ws);
    const style = await getXStyleProfile(ws);
    const suggestions = await growthBoostTweet(tweet, {
      company: brief.company_name,
      voiceRules: brief.voice_rules,
      styleProfile: style,
    });
    return { ok: true, suggestions };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't boost the tweet." };
  }
}

/** Schedule the (possibly edited) cleaned tweets across the day/week. */
export async function bulkScheduleTweetsAction(
  items: { text: string; mediaId?: string | null }[],
  config: { perDay: number; startHour?: number; endHour?: number },
): Promise<{ ok: boolean; scheduled?: number; when?: string[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const clean = items
    .map((it) => ({ text: it.text.trim(), mediaId: it.mediaId ?? null }))
    .filter((it) => it.text);
  if (!clean.length) return { ok: false, error: "No tweets to schedule." };
  try {
    const res = await scheduleBulkTweets(
      ws,
      clean,
      { perDay: Math.max(1, Math.min(config.perDay || 3, 8)), startHour: config.startHour, endHour: config.endHour },
      { name: displayName(user) },
    );
    return { ok: true, scheduled: res.scheduled, when: res.when };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't schedule the tweets." };
  }
}

/** Composer: post ONE tweet to X right now (real publish; lands in the sent tally). */
export async function postTweetNowAction(
  text: string,
  mediaId?: string | null,
  thread?: string[] | null,
): Promise<{ ok: boolean; summary?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await postSingleTweetNow(ws, { text, mediaId: mediaId ?? null, thread: thread ?? null }, { name: displayName(user), email: user.email ?? "" });
    return r.ok ? { ok: true, summary: r.summary } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't post the tweet." };
  }
}

/** Composer: schedule ONE tweet — or a whole thread — at a specific future time. */
export async function scheduleTweetAction(
  text: string,
  whenISO: string,
  mediaId?: string | null,
  thread?: string[] | null,
): Promise<{ ok: boolean; when?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await scheduleSingleTweet(ws, { text, mediaId: mediaId ?? null, whenISO, thread: thread ?? null }, { name: displayName(user) });
    return r.ok ? { ok: true, when: r.when } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't schedule the tweet." };
  }
}

/** Composer: turn pasted long text into a growth-optimized X thread (owner voice). */
export async function makeThreadAction(
  text: string,
): Promise<{ ok: boolean; tweets?: string[]; changes?: string[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await makeThreadFromText(ws, text, { boost: true });
    return r.ok ? { ok: true, tweets: r.tweets, changes: r.changes } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't build the thread." };
  }
}

/** Social page right rail: follower count, growth trend, tweets/day, last 20 sent. */
export async function getSocialStatsAction(): Promise<SocialStats | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getSocialStats(ws);
  } catch {
    return null;
  }
}

/** Reply Assistant: suggest value-add replies to a pasted tweet (link or text). */
export async function suggestRepliesAction(
  input: string,
  pastedText?: string,
): Promise<{
  ok: boolean;
  tweetId?: string;
  tweetText?: string;
  author?: string | null;
  suggestions?: { reply: string; note: string }[];
  needsText?: boolean;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const idMatch = input.match(/(?:twitter\.com|x\.com)\/[^/]+\/status\/(\d+)/i);
  const tweetId = idMatch?.[1];
  if (!tweetId) return { ok: false, error: "Paste a link to a tweet (e.g. x.com/user/status/12345…)." };

  // Prefer the API's copy of the tweet; fall back to the owner pasting the text.
  let tweetText = (pastedText ?? "").trim();
  let author: string | null = null;
  if (!tweetText) {
    const token = await getValidAccessToken(ws, "X (Twitter)");
    if (token) {
      const fetched = await getTweetById(token, tweetId);
      if (fetched) {
        tweetText = fetched.text;
        author = fetched.author;
      }
    }
  }
  if (!tweetText) return { ok: true, tweetId, needsText: true };

  try {
    const { brief } = await getPlanningContext(ws);
    const style = await getXStyleProfile(ws);
    const suggestions = await suggestReplies(
      { text: tweetText, author },
      {
        company: brief.company_name,
        idealCustomer: brief.ideal_customer_profile,
        voiceRules: brief.voice_rules,
        restrictedPhrases: brief.restricted_phrases,
        styleProfile: style,
      },
    );
    return { ok: true, tweetId, tweetText, author, suggestions };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't suggest replies." };
  }
}

/** Post a reply to a tweet (user-initiated). Gated by the global kill switch. */
export async function postReplyAction(
  tweetId: string,
  text: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (executionKilled()) return { ok: false, error: "Posting is paused (kill switch is on)." };
  const body = text.trim();
  if (!body) return { ok: false, error: "The reply is empty." };
  if (!/^\d+$/.test(tweetId)) return { ok: false, error: "That tweet link looks invalid." };
  const token = await getValidAccessToken(ws, "X (Twitter)");
  if (!token) return { ok: false, error: "Connect X first (from Integrations)." };
  try {
    const r = await postTweet(token, body, undefined, tweetId);
    return { ok: true, url: r.url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't post the reply." };
  }
}

/* ------------------------------ reply radar ------------------------------ */

export async function getXTargetsAction(): Promise<XTarget[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  return ws ? listXTargets(ws) : [];
}

export async function addXTargetAction(
  handle: string,
  note?: string,
): Promise<{ ok: boolean; target?: XTarget; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const clean = handle.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9_]{1,15}$/.test(clean)) {
    return { ok: false, error: "Enter a valid X handle (letters, numbers, underscores)." };
  }
  // Best-effort resolve the user id now (so the first refresh is faster).
  let xUserId: string | null = null;
  const token = await getValidAccessToken(ws, "X (Twitter)");
  if (token) {
    const u = await getUserByUsername(token, clean);
    if (u) xUserId = u.id;
  }
  try {
    const target = await addXTarget(ws, clean, note ?? "", xUserId);
    return { ok: true, target };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't add that account." };
  }
}

export async function removeXTargetAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (ws) await removeXTarget(ws, id);
  return { ok: true };
}

export async function getReplyOpportunitiesAction(): Promise<ReplyOpportunity[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  return ws ? listReplyOpportunities(ws) : [];
}

export async function refreshReplyRadarAction(): Promise<{
  ok: boolean;
  found?: number;
  readBlocked?: boolean;
  targets?: number;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await refreshReplyRadar(ws, { maxTargets: 8, perTarget: 10, draftTop: 2 });
    return { ok: true, found: r.found, readBlocked: r.readBlocked, targets: r.targets };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't refresh the radar." };
  }
}

export async function dismissOpportunityAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (ws) await dismissOpportunity(ws, id);
  return { ok: true };
}

/** Draft (or re-draft) reply options for an opportunity on demand. */
export async function draftOpportunityRepliesAction(
  id: string,
): Promise<{ ok: boolean; suggestions?: { reply: string; note: string }[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const opp = await getOpportunity(ws, id);
  if (!opp) return { ok: false, error: "Opportunity not found." };
  try {
    const { brief } = await getPlanningContext(ws);
    const style = await getXStyleProfile(ws);
    const suggestions = await suggestReplies(
      { text: opp.tweet_text, author: opp.author_handle },
      {
        company: brief.company_name,
        idealCustomer: brief.ideal_customer_profile,
        voiceRules: brief.voice_rules,
        restrictedPhrases: brief.restricted_phrases,
        styleProfile: style,
      },
    );
    await setOpportunityReplies(ws, id, suggestions);
    return { ok: true, suggestions };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't draft replies." };
  }
}

/** Post the owner's reply to an opportunity's tweet, then mark it replied. */
export async function postOpportunityReplyAction(
  id: string,
  text: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (executionKilled()) return { ok: false, error: "Posting is paused (kill switch is on)." };
  const body = text.trim();
  if (!body) return { ok: false, error: "The reply is empty." };
  const opp = await getOpportunity(ws, id);
  if (!opp) return { ok: false, error: "Opportunity not found." };
  const token = await getValidAccessToken(ws, "X (Twitter)");
  if (!token) return { ok: false, error: "Connect X first (from Integrations)." };
  try {
    const r = await postTweet(token, body, undefined, opp.tweet_id);
    await markOpportunityReplied(ws, id, r.url);
    return { ok: true, url: r.url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't post the reply." };
  }
}

/**
 * Create a task from a plain-language request. Operator plans it first —
 * interpreting intent, choosing the integrations it needs, and drafting the
 * actual content — so it lands ready to review and (once approved) execute for
 * real. Falls back to a bare task when AI drafting isn't configured.
 */
export async function createTaskAction(
  input: { title: string; notes?: string },
): Promise<{ ok: boolean; taskId?: string; title?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const ctx = await getPlanningContext(ws);
    let planned: PlannedTask;
    if (hasAnthropicKey()) {
      planned = await planTask({ title: input.title, notes: input.notes }, ctx);
    } else {
      planned = {
        title: input.title.slice(0, 120),
        category: "admin",
        affected_systems: [],
        risk_level: "low",
        requires_approval: true,
        rationale: input.notes?.trim() || "Created manually.",
        draft: input.notes?.trim() || "",
        needs_connection: [],
      };
    }
    // The approval center is human-in-the-loop: anything that touches a real
    // system must be approved before it runs, regardless of the model's guess.
    if (planned.affected_systems.length > 0) planned.requires_approval = true;
    // Operator Lite: a member's task lands on their own plane.
    const { scopeUserId } = await getViewer(user.id, ws);
    const taskId = await createPlannedTask(ws, planned, { name: displayName(user) }, scopeUserId);
    return { ok: true, taskId, title: planned.title };
  } catch (e) {
    console.error("[createTask] failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't create the task." };
  }
}

/** Run an agent now — it prepares a fresh task (and ships it if on auto). */
export async function runAgentAction(agentId: string): Promise<RunAgentResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  // Operator Lite: a member's agent run works on their plane (own tasks, own integrations).
  const { scopeUserId } = await getViewer(user.id, ws);
  return runAgentForWorkspace(ws, agentId, { name: displayName(user), email: user.email ?? "" }, {}, scopeUserId);
}

/** Have a task's assigned agent draft the deliverable (then it awaits approval). */
export async function runTaskAction(taskId: string): Promise<RunTaskResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return runTaskWithAgent(ws, taskId);
}

/** Run email triage now — the Admin agent reads + prioritizes your unread inbox. */
export async function runEmailTriageAction(): Promise<TriageResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return runEmailTriage(ws, scopeUserId);
}

/** Run Notion triage now — read shared Notion pages and turn action items into tasks. */
export async function runNotionTriageAction(): Promise<NotionTriageResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return runNotionTriage(ws, { name: displayName(user) });
}

/* ------------------------------ Email Manager ------------------------------ */

/** Load the Email Manager: a live inbox page (filtered to the chosen Gmail category
 *  tabs) + the triage overlay + settings. */
export async function getEmailManagerAction(
  pageToken?: string,
  categories?: string[],
): Promise<EmailManagerState | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await getEmailManagerState(ws, pageToken, categories, scopeUserId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load your inbox." };
  }
}

/** Triage the given inbox messages (all shown, or the ones the user checked). */
export async function triageEmailsAction(messageIds: string[]): Promise<TriageResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return triageMessages(ws, messageIds, scopeUserId);
}

/** Fetch one email's full body for the reader pane. */
export async function getEmailBodyAction(messageId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return getEmailBody(ws, messageId, scopeUserId);
}

/** Save the user's edits to a drafted reply. */
export async function saveEmailDraftAction(messageId: string, draft: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return saveEmailDraft(ws, messageId, draft, scopeUserId);
}

/** Send the drafted reply in-thread, then mark it sent. */
export async function sendEmailReplyAction(messageId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return sendEmailReply(ws, messageId, scopeUserId);
}

/** Archive an email — removes it from the inbox. */
export async function archiveEmailAction(messageId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return archiveEmail(ws, messageId, scopeUserId);
}

/** Move an email to Trash — recoverable in Gmail for 30 days, not a permanent delete. */
export async function trashEmailAction(messageId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return trashEmail(ws, messageId, scopeUserId);
}

/** Push the recent triage summary into the Executive's memory. Owner-only. */
export async function sendInboxSummaryToExecutiveAction(): Promise<InboxSummaryResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false, error: "Not available for team members." };
  return summarizeInboxToExecutive(ws);
}

/** Save the founder's email signature + reply style + auto-triage cadence. */
export async function saveEmailSettingsAction(settings: EmailSettings) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return saveEmailSettings(ws, settings, scopeUserId);
}

/** Upload a signature logo; returns its storage path + public URL for the builder. */
export async function uploadSignatureLogoAction(
  formData: FormData,
): Promise<{ ok: true; path: string; url: string; mime: string } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file provided." };
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: "Unsupported image type — use PNG, JPEG, WebP, or GIF." };
  }
  if (file.size > MAX_LOGO_BYTES) return { ok: false, error: "Logo is too large (max 2 MB)." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const { path, url } = await uploadSignatureLogoBytes(ws, randomUUID(), bytes, file.type);
    return { ok: true, path, url, mime: file.type };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/* ----------------------- outbound email composer ------------------------ */

/** Draft one email per instruction (single or bulk) for review. */
export async function composeOutboundDraftsAction(intents: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return composeOutboundDrafts(ws, intents, scopeUserId);
}

/** The outbound review queue (everything not yet sent). */
export async function listOutboundDraftsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  const { scopeUserId } = await getViewer(user.id, ws);
  return listOutboundDrafts(ws, scopeUserId);
}

/** Recently sent mail with open-tracking status (owner outbound shows opens). */
export async function listSentOutboundAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  const { scopeUserId } = await getViewer(user.id, ws);
  return listSentOutbound(ws, scopeUserId);
}

/** Edit a draft's recipient / cc / bcc / subject / body before sending. */
export async function updateOutboundDraftAction(
  id: string,
  patch: { to_email?: string; cc?: string; bcc?: string; subject?: string; body?: string },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return updateOutboundDraft(ws, id, patch, scopeUserId);
}

/** Schedule a draft to auto-send at a future time. */
export async function scheduleOutboundDraftAction(id: string, whenISO: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return scheduleOutboundDraft(ws, id, whenISO, scopeUserId);
}

/** Cancel a scheduled send. */
export async function unscheduleOutboundDraftAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return unscheduleOutboundDraft(ws, id, scopeUserId);
}

/** Send any scheduled drafts whose time has arrived (called on composer open +
 *  poll, so scheduling works without waiting for the cron). Returns sent/failed ids. */
export async function flushDueOutboundDraftsAction() {
  const user = await getCurrentUser();
  if (!user) return { sent: [] as string[], failed: [] as { id: string; error: string }[] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { sent: [] as string[], failed: [] as { id: string; error: string }[] };
  const { scopeUserId } = await getViewer(user.id, ws);
  return flushDueOutboundDrafts(ws, scopeUserId);
}

/* -------------------------------- boardroom ------------------------------- */

/** The board roster + recent deliberations. */
export async function getBoardroomAction(): Promise<BoardroomView | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    return await getBoardroom(ws);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load the boardroom." };
  }
}

/** Convene the board on a matter (creates the session; drive it with advanceBoardAction). */
export async function conveneBoardAction(question: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return conveneBoard(ws, question);
}

/** Run the session's next deliberation stage (openings → rebuttals → verdict). */
export async function advanceBoardAction(sessionId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return advanceBoard(ws, sessionId);
}

/** Load one deliberation (transcript + verdict). */
export async function getBoardSessionAction(
  sessionId: string,
): Promise<{ session: BoardSession } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    return { session: await getBoardSession(ws, sessionId) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load that deliberation." };
  }
}

/** Run the board's autonomous scan now (manual trigger). */
export async function scanBoardNowAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await runBoardScan(ws);
    return { ok: true as const, created: r.created };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "The scan failed." };
  }
}

/** Run a scan only if the cadence is due (page-load poke, so it works without cron). */
export async function scanBoardIfDueAction() {
  const user = await getCurrentUser();
  if (!user) return { ran: false, created: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ran: false, created: 0 };
  try {
    return await runBoardScanIfDue(ws);
  } catch {
    return { ran: false, created: 0 };
  }
}

/** Set how often the board scans on its own (off | daily | weekly). */
export async function setBoardCadenceAction(cadence: BoardCadence) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return setBoardCadence(ws, cadence);
}

/** Mark one alert read / dismissed / actioned. */
export async function setBoardAlertStatusAction(id: string, status: BoardAlertStatus) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return setAlertStatus(ws, id, status);
}

/** Mark every new alert read (clears the badge). */
export async function markAllBoardAlertsReadAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return markAllAlertsRead(ws);
}

/** Unread board-alert count for the sidebar badge. */
export async function getBoardAlertCountAction(): Promise<number> {
  const user = await getCurrentUser();
  if (!user) return 0;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return 0;
  try {
    return await unreadBoardAlertCount(ws);
  } catch {
    return 0;
  }
}

/** Submit the founder's response to the debate before the board rules (empty = skip). */
export async function respondToBoardAction(sessionId: string, text: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return respondToBoard(ws, sessionId, text);
}

/** Post-verdict: discuss the verdict with the board (they may revise it). */
export async function discussWithBoardAction(sessionId: string, message: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return discussWithBoard(ws, sessionId, message);
}

/** Accept the board's verdict as final — locks it and enables the handoff. */
export async function acceptBoardVerdictAction(sessionId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return acceptBoardVerdict(ws, sessionId);
}

/** Delete a deliberation. */
export async function deleteBoardSessionAction(sessionId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return deleteBoardSession(ws, sessionId);
}

/** Hand a completed verdict to the Executive as a project + tracked directives. */
export async function handVerdictToExecutiveAction(sessionId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return handVerdictToExecutive(ws, sessionId);
}

/** Turn a board alert into a task on the Approval Center. */
export async function boardAlertToTaskAction(alertId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return alertToTask(ws, alertId);
}

/** Mark a tracked directive done / dropped / etc. */
export async function setBoardDirectiveStatusAction(id: string, status: BoardDirectiveStatus) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return setDirectiveStatus(ws, id, status);
}

/** Set the board's mission/goal (empty restores the default). */
export async function setBoardMissionAction(mission: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return setBoardMission(ws, mission);
}

/** Edit a board member's name / emoji / mandate. */
export async function updateBoardMemberAction(
  memberId: string,
  patch: { name?: string; emoji?: string; mandate?: string },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return updateBoardMember(ws, memberId, patch);
}

/** Restore a board member to its suggested archetype. */
export async function resetBoardMemberAction(memberId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return resetBoardMember(ws, memberId);
}

/** Send one outbound draft now. */
export async function sendOutboundDraftAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return sendOutboundDraft(ws, id, scopeUserId);
}

/** Send several outbound drafts at once. */
export async function bulkSendOutboundDraftsAction(ids: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return bulkSendOutboundDrafts(ws, ids, scopeUserId);
}

/** Refine one draft per a short instruction (warmer / shorter / custom). */
export async function refineOutboundDraftAction(id: string, instruction: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return refineOutboundDraft(ws, id, instruction, scopeUserId);
}

/** Re-draft one email from its original instruction. */
export async function regenerateOutboundDraftAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return regenerateOutboundDraft(ws, id, scopeUserId);
}

/** Discard an outbound draft. */
export async function discardOutboundDraftAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return discardOutboundDraft(ws, id, scopeUserId);
}

/** Check for new mail now — sweep unread Primary+Updates, triage + draft, notify Executive. */
export async function checkInboxNowAction(): Promise<TriageResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return runEmailTriage(ws, scopeUserId);
}

/** Bulk-send the given drafted replies (all ready, or the checked subset). */
export async function bulkSendRepliesAction(messageIds: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return bulkSendReplies(ws, messageIds, scopeUserId);
}

/** The review queue — all triaged emails with a ready draft to approve + send. */
export async function getDraftQueueAction(): Promise<{ items: EmailListItem[] } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return { items: await listDraftQueue(ws, scopeUserId) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load your drafts." };
  }
}

/** The focused "needs attention" queue — unhandled, important emails. */
export async function getAttentionQueueAction(): Promise<{ items: EmailListItem[] } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return { items: await listAttentionQueue(ws, scopeUserId) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load these emails." };
  }
}

/** Bulk-archive the given messages (the agent's low-value suggestions, on your approval). */
export async function bulkArchiveAction(messageIds: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return bulkArchive(ws, messageIds, scopeUserId);
}

/** Learn the founder's signature + reply style from their recent Sent mail (to review + save). */
export async function learnEmailStyleAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return learnEmailStyleFromSent(ws, scopeUserId);
}

/* --------------------------- Operator (admin) ----------------------------- */

/** Cross-tenant AI usage ranking — admin-email gated (ADMIN_EMAILS). */
export async function getAiUsageReportAction(days?: number): Promise<AiUsageReport | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  if (!isAdminEmail(user.email)) return { error: "Not authorized." };
  try {
    return await getAiUsageReport(days);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load the usage report." };
  }
}

/* ----------------------------- Command Center ------------------------------ */

/** Load the user's Command Center goals doc (seeds an empty one if none yet). */
export async function getCommandCenterAction(): Promise<CommandCenterDoc | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await getCommandCenterDoc(ws, scopeUserId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load your Command Center." };
  }
}

/** Persist the whole Command Center doc (client-authoritative autosave). */
export async function saveCommandCenterAction(doc: CommandCenterDoc) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  return saveCommandCenterDoc(ws, doc, scopeUserId);
}

/** Push the current goals into the Executive's memory, on command. Owner-only. */
export async function sendGoalsToExecutiveAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false as const, error: "Not available for team members." };
  return sendGoalsToExecutive(ws);
}

/** Ask the Executive to propose goals from the business context (user accepts what they want). Owner-only. */
export async function suggestGoalsAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false as const, error: "Not available for team members." };
  return suggestGoals(ws);
}

/** Send the current goals into the Deep Dive pipeline as a source (updates company knowledge). Owner-only. */
export async function sendGoalsToDeepDiveAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if ((await getViewer(user.id, ws)).isMember) return { ok: false as const, error: "Not available for team members." };
  return sendGoalsToDeepDive(ws);
}

/** Export a document to Notion (creates a page under a shared Notion page). */
export async function sendDocumentToNotionAction(
  documentId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  const doc = await getDocumentById(ws, documentId);
  if (!doc) return { ok: false, error: "Document not found." };
  const token = await getValidAccessToken(ws, "Notion");
  if (!token) return { ok: false, error: "Connect Notion in Integrations first." };
  try {
    const page = await createNotionPage(token, { title: doc.name, content: doc.content });
    if (page.url) await setDocumentNotionUrl(ws, documentId, page.url);
    return { ok: true, url: page.url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't send to Notion." };
  }
}

/* --------------------------- AI drafting --------------------------- */

export async function generateDraft(
  req: DraftRequest,
): Promise<{ content?: string; error?: string }> {
  if (!hasAnthropicKey()) return { error: "AI drafting is not configured." };
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  try {
    const content = await draftWithClaude(req);
    return { content };
  } catch (e) {
    console.error("[generateDraft] failed:", e instanceof Error ? e.message : e);
    return { error: e instanceof Error ? e.message : "AI drafting failed." };
  }
}

/* ----------------------------- auth -------------------------------- */

export async function signInAction(
  email: string,
  password: string,
): Promise<{ error?: string }> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
  } catch (e) {
    // The auth REQUEST itself threw (not a wrong-password response) — Supabase is
    // unreachable/misconfigured (paused project, bad env, network). Log the real
    // cause for the server logs and show the user a clear, non-generic message.
    console.error("[signInAction] auth request failed:", e instanceof Error ? e.message : e);
    return { error: "We couldn't reach the sign-in service. Please try again in a moment." };
  }
  redirect("/approvals");
}

/** The request's own origin — works on any deployment URL, not just APP_URL. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : APP_URL;
}

export async function signUpAction(
  email: string,
  password: string,
  name: string,
): Promise<{ error?: string; needsConfirmation?: boolean }> {
  const supabase = await createSupabaseServerClient();
  const origin = await requestOrigin();
  let data: Awaited<ReturnType<typeof supabase.auth.signUp>>["data"];
  try {
    const res = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        // Confirmation link returns here to establish the session, then → onboarding.
        emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
      },
    });
    if (res.error) return { error: res.error.message };
    data = res.data;
  } catch (e) {
    console.error("[signUpAction] signUp request failed:", e instanceof Error ? e.message : e);
    return { error: "We couldn't reach the sign-up service. Please try again in a moment." };
  }

  // Session present → email confirmation is off. Provision the profile +
  // workspace now (so it always exists before onboarding), then go to setup.
  if (data.session && data.user) {
    await ensureProvisioned(data.user.id, email, name).catch((e) =>
      console.error("[signUp provision] failed:", e instanceof Error ? e.message : e),
    );
    redirect("/onboarding");
  }

  // No session → Supabase requires email confirmation. For local/dev testing
  // (AUTH_AUTOCONFIRM=true) confirm immediately via the service role and sign in,
  // so signup is exercisable end-to-end without waiting on email delivery.
  // In production this stays off — real confirmation (custom SMTP) is required.
  let autoConfirmed = false;
  if (process.env.AUTH_AUTOCONFIRM === "true" && data.user) {
    try {
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const admin = createSupabaseAdminClient();
      await admin.auth.admin.updateUserById(data.user.id, { email_confirm: true });
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) return { error: signInError.message };
      autoConfirmed = true;
    } catch (e) {
      console.error("[signUp autoconfirm] failed:", e instanceof Error ? e.message : e);
    }
  }
  if (autoConfirmed && data.user) {
    await ensureProvisioned(data.user.id, email, name).catch((e) =>
      console.error("[signUp provision] failed:", e instanceof Error ? e.message : e),
    );
    redirect("/onboarding");
  }

  return { needsConfirmation: true };
}

/** Send a password-reset email. Always returns ok — never reveal which emails exist. */
export async function requestPasswordResetAction(email: string): Promise<{ ok: true }> {
  if (email.trim()) {
    try {
      const supabase = await createSupabaseServerClient();
      const origin = await requestOrigin();
      await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
    } catch (e) {
      // Swallow for the USER (never leak whether an account exists), but LOG the
      // real cause so a genuine outage (Supabase unreachable) is visible in logs.
      console.error("[requestPasswordResetAction] failed:", e instanceof Error ? e.message : e);
    }
  }
  return { ok: true };
}

/** Set a new password for the recovery-session user, then send them into the app. */
export async function updatePasswordAction(password: string): Promise<{ error?: string }> {
  if (password.length < 6) return { error: "Password must be at least 6 characters." };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
  } catch (e) {
    console.error("[updatePasswordAction] failed:", e instanceof Error ? e.message : e);
    return { error: "We couldn't reach the account service. Please try again in a moment." };
  }
  redirect("/approvals");
}

/**
 * Persist guided onboarding: write the brief + workspace name + default
 * permission mode, then mark the user onboarded (auth metadata) so middleware
 * lets them into the app on the next request.
 */
export async function completeOnboardingAction(
  input: OnboardingInput,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  try {
    // Guarantee profile + workspace exist before applying onboarding, in case the
    // initial load didn't provision (session cookie not ready right after signup).
    await ensureProvisioned(user.id, user.email ?? "", input.user_name);
    await applyOnboardingForUser(user.id, input);
    // Seed the boardroom with the founder's chosen goal + member names.
    if (input.boardGoal !== undefined || input.boardMembers) {
      const ws = await workspaceIdForUser(user.id);
      if (ws) await seedBoardFromOnboarding(ws, input.boardGoal ?? "", input.boardMembers ?? []);
    }
    const prevName = (user.user_metadata as { full_name?: string } | undefined)?.full_name ?? "";
    await supabase.auth.updateUser({
      data: { onboarded: true, full_name: input.user_name || prevName },
    });
    return { ok: true };
  } catch (e) {
    console.error("[completeOnboarding] failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: e instanceof Error ? e.message : "Onboarding failed." };
  }
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  // Navigation is handled by the caller so it works uniformly in both modes.
}

/**
 * HARD-reset the account: permanently wipe the workspace and send the user back
 * through onboarding. The typed phrase is re-validated server-side (defense in
 * depth — the 3-gate UI is not the only check). The next load re-provisions a
 * fresh clean-slate workspace.
 */
export async function hardResetAccountAction(confirmation: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  if (confirmation.trim().toUpperCase() !== "RESET") {
    return { ok: false, error: "Type RESET to confirm." };
  }
  try {
    await hardResetWorkspace(user.id);
    // Route back through onboarding (a brand-new-account experience).
    await supabase.auth.updateUser({ data: { onboarded: false } });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Reset failed." };
  }
}

/* ---------------------------- Opportunities ----------------------------- */

export interface OpportunitiesView {
  scanners: OpportunityScanner[];
  opportunities: Opportunity[];
  location: { city: string; state: string; country: string };
}

/** Everything the Opportunities page renders: scanners, findings, location. */
export async function getOpportunitiesAction(): Promise<OpportunitiesView> {
  const empty: OpportunitiesView = { scanners: [], opportunities: [], location: { city: "", state: "", country: "" } };
  const user = await getCurrentUser();
  if (!user) return empty;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return empty;
  const [bundle, location] = await Promise.all([getOpportunitiesBundle(ws), getBriefLocation(ws)]);
  return { ...bundle, location };
}

/** Save a scanner's configuration (enable, cadence, autonomy mode, scope, sources). */
export async function saveOpportunityScannerAction(
  type: OpportunityType,
  patch: ScannerPatch,
): Promise<{ ok: boolean; scanner?: OpportunityScanner; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const scanner = await saveScanner(ws, type, patch);
    return { ok: true, scanner };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save the scanner." };
  }
}

/** Run a scan right now (user-triggered) and return how many new items it found. */
export async function scanOpportunitiesNowAction(
  type: OpportunityType,
): Promise<{ ok: boolean; found: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, found: 0, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, found: 0, error: "No workspace." };
  return scanNow(ws, type);
}

/** Shortlist / dismiss / reset a found opportunity. */
export async function setOpportunityStatusAction(
  id: string,
  status: OpportunityStatus,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false };
  return setOpportunityStatus(ws, id, status);
}

/** Draft a grant application plan (a "planning" project) from a found grant. */
export async function draftGrantPlanAction(
  opportunityId: string,
): Promise<{ ok: boolean; projectId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  return draftGrantPlan(ws, opportunityId);
}

/** Save the company location the scanners search around. */
export async function saveOpportunityLocationAction(loc: {
  city: string;
  state: string;
  country: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    await saveBriefLocation(ws, loc);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save location." };
  }
}

// ── Ads Manager ─────────────────────────────────────────────────────────────

/** Propose ad campaigns from the business strategy (to prefill the composer). */
export async function suggestAdCampaignsAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return suggestCampaigns(ws);
}

/** Generate a launch-ready, multi-platform ad campaign from an objective. */
export async function createAdCampaignAction(input: {
  objective: string;
  platforms: AdPlatform[];
  budgetCents?: number;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return createAdCampaign(ws, input);
}

/** List past ad campaigns for the history rail. */
export async function listAdCampaignsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listAdCampaigns(ws);
  } catch {
    return [];
  }
}

/** Load one campaign with all its platform creatives. */
export async function getAdCampaignAction(
  id: string,
): Promise<{ campaign: AdCampaign } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { error: "No workspace." };
  try {
    return { campaign: await getAdCampaign(ws, id) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't load that campaign." };
  }
}

/** Edit one creative's copy / targeting / image. */
export async function updateAdCreativeAction(
  id: string,
  patch: {
    headline?: string;
    primary_text?: string;
    description?: string;
    cta?: string;
    audience?: string;
    geo?: string;
    image_url?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateAdCreative(ws, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the edit." };
  }
}

/** Delete an ad campaign and its creatives. */
export async function deleteAdCampaignAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteAdCampaign(ws, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the campaign." };
  }
}

/** Set the campaign's click destination (drives per-platform UTM links). */
export async function setAdDestinationAction(id: string, url: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setCampaignDestination(ws, id, url);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the URL." };
  }
}

/** Whether X Ads is connected (drives the publish vs. setup UI). */
export async function getXAdsStatusAction() {
  const user = await getCurrentUser();
  if (!user) return { configured: false, ready: false, missing: [] as string[] };
  return xAdsStatus();
}

/** Publish an X creative to X Ads — creates it PAUSED, or dry-runs if not connected. */
export async function publishAdToXAction(creativeId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await publishCreativeToX(ws, creativeId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't publish." };
  }
}

/** Current placement (X campaign id + status) for one creative. */
export async function getAdPlacementAction(creativeId: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getPlacement(ws, creativeId);
  } catch {
    return null;
  }
}

/** Flip a paused X placement live — starts spending. Explicit, human-triggered. */
export async function activateAdPlacementAction(placementId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return activatePlacement(ws, placementId);
}

/** Pause a live X placement — stops spending. */
export async function pauseAdPlacementAction(placementId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  return pausePlacement(ws, placementId);
}

/** Mark one platform's ad launched / back to draft, with an optional placement note. */
export async function setAdCreativeStatusAction(
  creativeId: string,
  status: "draft" | "launched",
  placementRef?: string,
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setCreativeStatus(ws, creativeId, status, placementRef);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the ad." };
  }
}

// ── Team Room ───────────────────────────────────────────────────────────────

export async function listTeamMembersAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listTeamMembers(ws);
  } catch {
    return [];
  }
}

export async function createTeamMemberAction(input: TeamMemberInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  // Per-seat billing: a new teammate consumes a seat (advisors don't). Blocked only
  // when billing is enforced and the plan's seats are full.
  if (input.member_type !== "advisor") {
    const seat = await seatGuard(ws);
    if (!seat.ok) return seat;
  }
  try {
    return await createTeamMember(ws, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the member." };
  }
}

/** Per-seat gate: does the workspace have room for one more teammate? Owner-facing message. */
async function seatGuard(workspaceId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const seat = await getSeatUsage(workspaceId);
  if (seat.canAdd) return { ok: true };
  return {
    ok: false,
    error: `You've used all ${seat.included} team seat${seat.included === 1 ? "" : "s"} on your plan. Upgrade in Billing to add more team members.`,
  };
}

/** Operator Lite / per-seat billing: team seat usage vs. the plan allowance. */
export async function getSeatUsageAction() {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getSeatUsage(ws);
  } catch {
    return null;
  }
}

export async function updateTeamMemberAction(id: string, patch: Partial<TeamMemberInput>) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateTeamMember(ws, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the member." };
  }
}

export async function deleteTeamMemberAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteTeamMember(ws, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't remove the member." };
  }
}

/** Operator Lite owner oversight: each linked member's open-task count + whether
 *  they've connected their own email. Owner-only (reads across member planes). */
export async function getMemberWorkloadsAction(): Promise<Record<string, { openTasks: number; hasEmail: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return {};
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return {};
  if ((await getWorkspaceRole(ws, user.id)) !== "owner") return {};
  try {
    return await getMemberWorkloads(ws);
  } catch {
    return {};
  }
}

/** Operator Lite: set which app pages a team member can open. Owner-only. */
export async function setMemberPageAccessAction(id: string, pages: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner") return { ok: false as const, error: "Only the workspace owner can set page access." };
  try {
    return await setMemberPageAccess(ws, id, pages);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update page access." };
  }
}

/** Set a member's in-team role and/or manager. Owner-only — this is the hierarchy wall. */
export async function setTeamMemberOrgAction(
  id: string,
  patch: { team_role?: "manager" | "contributor"; manager_id?: string | null },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner") return { ok: false as const, error: "Only the workspace owner can change roles." };
  try {
    return await setMemberOrg(ws, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the role." };
  }
}

// ── Human projects + delegation (Phase 2) ────────────────────────────────────

export async function listHumanProjectsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listHumanProjects(ws);
  } catch {
    return [];
  }
}

export async function createHumanProjectAction(input: HumanProjectInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner" && role !== "manager") {
    return { ok: false as const, error: "Only owners and managers can create projects." };
  }
  try {
    return await createHumanProject(ws, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the project." };
  }
}

export async function updateHumanProjectAction(id: string, patch: Partial<HumanProjectInput>) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner" && role !== "manager") {
    return { ok: false as const, error: "Only owners and managers can edit projects." };
  }
  try {
    return await updateHumanProject(ws, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the project." };
  }
}

export async function deleteHumanProjectAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner" && role !== "manager") {
    return { ok: false as const, error: "Only owners and managers can delete projects." };
  }
  try {
    return await deleteHumanProject(ws, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the project." };
  }
}

/** Assign a full AI project to a team member (or clear it with member_id null). Owner-only. */
export async function assignProjectToMemberAction(
  projectId: string,
  opts: { member_id: string | null; manager_id?: string | null },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner") return { ok: false as const, error: "Only the owner can assign projects." };
  try {
    return await assignProjectToMember(ws, projectId, opts);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't assign the project." };
  }
}

/** Owner tracking board: every assigned AI project with live progress. Owner-only. */
export async function getAssignedProjectsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner") return [];
  try {
    return await listAssignedProjectsForOwner(ws);
  } catch {
    return [];
  }
}

// ── Member: run an assigned project (every write scoped to the assignment) ───

export async function getMyAssignedProjectsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listAssignedProjects(ws, user.id);
  } catch {
    return [];
  }
}

export async function getMyProjectDetailAction(projectId: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getMemberProjectDetail(ws, user.id, projectId);
  } catch {
    return null;
  }
}

/** Have the agent draft a task's deliverable — only inside a project assigned to you. */
export async function memberRunTaskAction(taskId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!(await memberOwnsTask(ws, user.id, taskId))) {
    return { ok: false as const, error: "That task isn't in a project assigned to you." };
  }
  try {
    return await runTaskWithAgent(ws, taskId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't run the task." };
  }
}

/** Approve + execute a task — only inside a project assigned to you. */
export async function memberApproveTaskAction(taskId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!(await memberOwnsTask(ws, user.id, taskId))) {
    return { ok: false as const, error: "That task isn't in a project assigned to you." };
  }
  try {
    return await runTaskExecution(ws, taskId, { name: displayName(user), email: user.email ?? "" });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't approve the task." };
  }
}

/** Reject a task — only inside a project assigned to you. */
export async function memberRejectTaskAction(taskId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!(await memberOwnsTask(ws, user.id, taskId))) {
    return { ok: false as const, error: "That task isn't in a project assigned to you." };
  }
  try {
    await rejectTaskForUser(ws, taskId);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't reject the task." };
  }
}

/** Edit a deliverable — only inside a project assigned to you. */
export async function memberUpdateTaskAssetAction(assetId: string, content: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!(await memberOwnsAsset(ws, user.id, assetId))) {
    return { ok: false as const, error: "That deliverable isn't in a project assigned to you." };
  }
  try {
    return await updateTaskAssetContent(ws, assetId, content);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save." };
  }
}

/** Advance an assigned project when its current phase is done — only if it's yours. */
export async function memberAdvanceProjectAction(projectId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!(await isProjectAssignedToMember(ws, projectId, user.id))) {
    return { ok: false as const, error: "That project isn't assigned to you." };
  }
  try {
    await advanceProject(ws, projectId);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't advance the project." };
  }
}

/** A manager/owner delegates a task to someone they manage. Permission enforced inside. */
export async function createDelegatedTaskAction(input: AssignmentInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createDelegatedTask(ws, user.id, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the task." };
  }
}

// ── Team goals (Phase 3) ─────────────────────────────────────────────────────

export async function listTeamGoalsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listTeamGoals(ws);
  } catch {
    return [];
  }
}

export async function getMyGoalsAction() {
  const user = await getCurrentUser();
  if (!user) return { team: [], mine: [], reports: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { team: [], mine: [], reports: [] };
  try {
    return await getMyGoals(ws, user.id);
  } catch {
    return { team: [], mine: [], reports: [] };
  }
}

export async function createTeamGoalAction(input: TeamGoalInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createTeamGoal(ws, user.id, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the goal." };
  }
}

export async function updateTeamGoalAction(
  id: string,
  patch: {
    title?: string;
    detail?: string;
    horizon?: "week" | "month" | "quarter";
    status?: "active" | "done";
    scope?: "team" | "individual";
    member_ids?: string[];
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateTeamGoal(ws, user.id, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the goal." };
  }
}

export async function deleteTeamGoalAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteTeamGoal(ws, user.id, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the goal." };
  }
}

export async function setMyGoalStatusAction(id: string, status: "active" | "done") {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setMyGoalStatus(ws, user.id, id, status);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the goal." };
  }
}

// ── Team documents (Phase 4) ─────────────────────────────────────────────────

export async function listTeamDocumentsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listTeamDocuments(ws);
  } catch {
    return [];
  }
}

export async function createTeamDocumentAction(input: TeamDocumentInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createTeamDocument(ws, user.id, input, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the document." };
  }
}

export async function deleteTeamDocumentAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteTeamDocument(ws, user.id, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't remove the document." };
  }
}

// ── Team chat (Phase 5) ──────────────────────────────────────────────────────

export async function listChatChannelsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listChatChannels(ws, user.id);
  } catch {
    return [];
  }
}

export async function markChannelReadAction(channelId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    await markChannelRead(ws, user.id, channelId);
    return { ok: true as const };
  } catch {
    return { ok: false as const };
  }
}

export async function deleteChatChannelAction(channelId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteChatChannel(ws, user.id, channelId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the channel." };
  }
}

export async function deleteChatMessageAction(messageId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteChatMessage(ws, user.id, messageId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the message." };
  }
}

// ── Team calendar + meetings (Phase: refinements) ────────────────────────────

export async function getTeamCalendarAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await getTeamCalendar(ws);
  } catch {
    return [];
  }
}

export async function getTeamCalendarRangeAction(fromISO: string, toISO: string) {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await getTeamCalendarRange(ws, fromISO, toISO);
  } catch {
    return [];
  }
}

/** OWNER-ONLY: the workspace's Google Calendar overlay. Gated to the owner so the
 *  connected (owner's) personal calendar never reaches team members. */
export async function getGoogleCalendarAction(fromISO: string, toISO: string) {
  const user = await getCurrentUser();
  if (!user) return { connected: false, items: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { connected: false, items: [] };
  const role = await getUserRoleInWorkspace(user.id, ws);
  if (role !== "owner") return { connected: false, items: [] };
  try {
    return await getGoogleCalendar(ws, fromISO, toISO);
  } catch {
    return { connected: false, items: [] };
  }
}

export async function listTeamEventsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listTeamEvents(ws);
  } catch {
    return [];
  }
}

export async function createTeamEventAction(input: TeamEventInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createTeamEvent(ws, user.id, input, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the entry." };
  }
}

export async function updateTeamEventAction(id: string, patch: TeamEventPatch) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateTeamEvent(ws, user.id, id, patch, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the entry." };
  }
}

export async function getMyNotificationsAction() {
  const user = await getCurrentUser();
  if (!user) return { items: [], unread: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { items: [], unread: 0 };
  try {
    return await listMyNotifications(ws, user.id);
  } catch {
    return { items: [], unread: 0 };
  }
}

export async function markNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await markMyNotificationsRead(ws, user.id);
  } catch {
    return { ok: false as const };
  }
}

export async function getNotifyChannelsAction() {
  const user = await getCurrentUser();
  if (!user) return { slack: false, email: false, zoom: false };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { slack: false, email: false, zoom: false };
  try {
    return await getNotifyChannels(ws);
  } catch {
    return { slack: false, email: false, zoom: false };
  }
}

export async function getTeamEventAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getTeamEvent(ws, id);
  } catch {
    return null;
  }
}

export async function deleteTeamEventAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteTeamEvent(ws, user.id, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't remove the entry." };
  }
}

export async function listTeamMeetingsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listTeamMeetings(ws);
  } catch {
    return [];
  }
}

/** The action items (assigned tasks) created from one meeting — for the email brief. */
export async function listMeetingAssignmentsAction(meetingId: string) {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listMeetingAssignments(ws, meetingId);
  } catch {
    return [];
  }
}

/** Every task created from a meeting — teammate assignments + owner/advisor
 *  board tasks — with assignee + live status, for the Meetings view. */
export async function listMeetingTasksAction(meetingId: string): Promise<MeetingTask[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listMeetingTasks(ws, meetingId);
  } catch {
    return [];
  }
}

/**
 * Stage a ready-made email in the Email Manager's outbound queue (no AI compose) —
 * used by "Email the team" on meeting briefs. Owner-plane; the user reviews +
 * sends it in /email. Returns the new draft id.
 */
export async function stageOutboundDraftAction(input: {
  to?: string;
  cc?: string;
  subject: string;
  body: string;
  recipientName?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  if (!input.subject.trim() && !input.body.trim()) return { ok: false as const, error: "Nothing to draft." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await stageOutboundDraft(ws, input, scopeUserId);
    return { ok: true as const, draftId: r.draft.id };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't stage the draft." };
  }
}

export async function createTeamMeetingAction(input: TeamMeetingInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createTeamMeeting(ws, user.id, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the meeting." };
  }
}

export async function updateTeamMeetingAction(
  id: string,
  patch: { title?: string; notes?: string; meeting_date?: string; attendee_ids?: string[]; decisions?: string[] },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateTeamMeeting(ws, user.id, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't save the meeting." };
  }
}

export async function deleteTeamMeetingAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteTeamMeeting(ws, user.id, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the meeting." };
  }
}

// ── Import a meeting from Notion (Team Meetings) ──────────────────────────────

export async function listNotionMeetingPagesAction(): Promise<{
  connected: boolean;
  pages: NotionMeetingPage[];
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { connected: false, pages: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { connected: false, pages: [] };
  try {
    return await listNotionMeetingPages(ws, user.id);
  } catch {
    return { connected: false, pages: [], error: "Couldn't list Notion pages." };
  }
}

export async function previewNotionMeetingAction(pageId: string, pageTitle?: string): Promise<MeetingPreview> {
  const empty: MeetingPreview = { ok: false, title: "", date: null, summary: "", notes: "", attendee_ids: [], actions: [] };
  const user = await getCurrentUser();
  if (!user) return { ...empty, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ...empty, error: "No workspace." };
  try {
    return await previewNotionMeeting(ws, user.id, pageId, pageTitle);
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : "Couldn't read that meeting." };
  }
}

export async function importNotionMeetingAction(input: MeetingImportInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await importNotionMeeting(ws, user.id, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't import the meeting." };
  }
}

// ── Shared Google Drive folder (Team Docs) ───────────────────────────────────

export async function browseTeamDriveAction(folderId?: string): Promise<DriveBrowse> {
  const user = await getCurrentUser();
  if (!user) return { connected: false, teamFolder: null, folder: null, entries: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { connected: false, teamFolder: null, folder: null, entries: [] };
  try {
    return await browseTeamDrive(ws, user.id, folderId);
  } catch {
    return { connected: false, teamFolder: null, folder: null, entries: [] };
  }
}

export async function getTeamDriveFolderAction() {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getTeamDriveFolder(ws);
  } catch {
    return null;
  }
}

export async function setTeamDriveFolderAction(folderUrlOrId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setTeamDriveFolder(ws, user.id, folderUrlOrId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't set the folder." };
  }
}

export async function clearTeamDriveFolderAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await clearTeamDriveFolder(ws, user.id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't clear the folder." };
  }
}

export async function createChatChannelAction(name: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createChatChannel(ws, user.id, name);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the channel." };
  }
}

export async function listChatMessagesAction(channelId: string) {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listChatMessages(ws, user.id, channelId);
  } catch {
    return [];
  }
}

export async function sendChatMessageAction(channelId: string, body: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await sendChatMessage(ws, user.id, channelId, body, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't send." };
  }
}

// ── Team Assistant (Phase 6, Haiku) ──────────────────────────────────────────

export async function getTeamAssistantHistoryAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await getTeamAssistantHistory(ws, user.id);
  } catch {
    return [];
  }
}

export async function sendTeamAssistantMessageAction(text: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await sendTeamAssistantMessage(ws, user.id, text);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "The assistant couldn't respond." };
  }
}

export async function listAssignmentsAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listAssignments(ws);
  } catch {
    return [];
  }
}

export async function createAssignmentAction(input: AssignmentInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createAssignment(ws, { ...input, actor_name: input.actor_name || displayName(user) });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the handoff." };
  }
}

export async function updateAssignmentAction(
  id: string,
  patch: {
    status?: AssignmentStatus;
    title?: string;
    handoff_note?: string;
    deadline?: string | null;
    stage?: string;
    notes?: string;
    remind_at?: string | null;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateAssignment(ws, id, patch, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the handoff." };
  }
}

/** The history timeline for one team task (Operating Board drawer). */
export async function listAssignmentEventsAction(assignmentId: string) {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listAssignmentEvents(ws, assignmentId);
  } catch {
    return [];
  }
}

/** Set a project's custom Operating Board workflow columns (owner/manager). */
export async function setProjectStagesAction(
  projectId: string,
  stages: { key: string; label: string }[],
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const role = await getWorkspaceRole(ws, user.id);
  if (role !== "owner" && role !== "manager") {
    return { ok: false as const, error: "Only owners and managers can edit workflow columns." };
  }
  try {
    return await setProjectStages(ws, projectId, stages);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the columns." };
  }
}

export async function deleteAssignmentAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await deleteAssignment(ws, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't delete the handoff." };
  }
}

// ── Team invites (Slice 2a) ─────────────────────────────────────────────────

export async function inviteTeamMemberAction(input: {
  memberId?: string;
  email: string;
  profile?: TeamMemberInput;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  // Per-seat billing: a brand-new invite consumes a seat. Re-inviting an existing
  // roster member (memberId set) doesn't, so only gate genuinely new teammates.
  if (!input.memberId) {
    const seat = await seatGuard(ws);
    if (!seat.ok) return seat;
  }
  try {
    // Build the accept link from the ACTUAL request host, so it's always the live
    // domain even if NEXT_PUBLIC_APP_URL isn't set/redeployed yet.
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    const proto = h.get("x-forwarded-proto") || "https";
    const baseUrl = host ? `${proto}://${host}` : undefined;
    return await inviteTeamMember(ws, user.id, { ...input, baseUrl, inviterName: displayName(user) });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't send the invite." };
  }
}

export async function listInvitesAction() {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listInvites(ws);
  } catch {
    return [];
  }
}

export async function revokeInviteAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await revokeInvite(ws, id);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't revoke the invite." };
  }
}

/** Accept an invite as the logged-in user (their email must match the invite). */
export async function acceptInviteAction(token: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Please sign in to accept this invite." };
  try {
    return token
      ? await acceptInvite(user.id, user.email ?? "", token)
      : await acceptPendingInvite(user.id, user.email ?? "");
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't accept the invite." };
  }
}

/** Public — what workspace + email an invite token is for (drives the accept page). */
export async function getInviteAction(token: string) {
  try {
    return await getInviteByToken(token);
  } catch {
    return { valid: false as const, email: "", workspaceName: "", error: "Couldn't load this invite." };
  }
}

/** Public — create the invitee's account (email + password) and join them. The token
 *  is the credential; no session is required. */
export async function acceptInviteWithPasswordAction(token: string, password: string) {
  try {
    return await acceptInviteWithPassword(token, password);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't complete signup." };
  }
}

// ── Member portal ───────────────────────────────────────────────────────────

export async function getPortalDataAction() {
  const user = await getCurrentUser();
  if (!user) return { member: null, assignments: [], reports: [], projects: [] };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { member: null, assignments: [], reports: [], projects: [] };
  try {
    return await getPortalData(ws, user.id);
  } catch {
    return { member: null, assignments: [], reports: [], projects: [] };
  }
}

export async function updateMyAssignmentStatusAction(id: string, status: AssignmentStatus) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateMyAssignmentStatus(ws, user.id, id, status);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update." };
  }
}

// ── Approval Center triage ("Plan my day") ──────────────────────────────────

export async function planApprovalCenterAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await planApprovalCenter(ws);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't build the plan." };
  }
}

export async function getTaskPlanAction() {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await getLatestPlan(ws);
  } catch {
    return null;
  }
}

export async function clearTaskPlanAction() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    await clearPlan(ws);
    return { ok: true as const };
  } catch {
    return { ok: false as const };
  }
}

export async function setTaskPriorityAction(taskId: string, priority: Priority) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setTaskPriority(ws, taskId, priority);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't set priority." };
  }
}

/** Email intent: obvious "email/reply/message someone" phrasings. Borderline
 *  cases fall through to the Executive, which can still draft via its tools. */
const EMAIL_INTENT = /\b(e-?mails?|reply to|respond to|follow[- ]?up with|send (?:an? )?(?:note|message|update|reminder|invite|email)? ?to)\b/i;

/**
 * Route a Command Center daily-goal item by intent: email tasks are drafted into
 * the Email Manager (recipient resolved via HubSpot/Gmail); everything else goes
 * to the Executive, which now has the tools to act on it.
 */
export async function routeDailyGoalAction(text: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  // Owner-only: this routes into the Executive (an owner surface).
  if ((await getViewer(user.id, ws)).isMember) return { ok: false as const, error: "Not available for team members." };
  const clean = text.trim();
  if (!clean) return { ok: false as const, error: "Nothing to send." };
  try {
    if (EMAIL_INTENT.test(clean)) {
      const r = await composeOutboundDrafts(ws, [clean.slice(0, 500)]);
      if (!r.ok) return { ok: false as const, error: r.error };
      return { ok: true as const, label: "Drafted in Email Manager", href: "/email" };
    }
    // The Executive now has lookup_person / search_inbox / draft_email + is told
    // to act; the reply + any draft show in /executive and /email.
    await sendExecutiveMessage(
      ws,
      `From my Command Center daily plan — take this on: "${clean.slice(0, 500)}". Resolve anyone named, draft any emails into the Email Manager, and take the next concrete step.`,
    );
    return { ok: true as const, label: "Sent to Executive", href: "/executive" };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't route the goal." };
  }
}

// ── Email attachments ───────────────────────────────────────────────────────

export async function uploadOutboundAttachmentAction(draftId: string, formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  const { scopeUserId } = await getViewer(user.id, ws);
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false as const, error: "No file provided." };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false as const, error: "File is too large (max 15 MB)." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = file.type || "application/octet-stream";
    const { path } = await uploadAttachmentBytes(ws, randomUUID(), bytes, mime, file.name);
    return await addOutboundAttachment(ws, draftId, { name: file.name, path, mime, size: file.size }, scopeUserId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Upload failed." };
  }
}

export async function removeOutboundAttachmentAction(draftId: string, attachmentId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  const { scopeUserId } = await getViewer(user.id, ws);
  try {
    return await removeOutboundAttachment(ws, draftId, attachmentId, scopeUserId);
  } catch {
    return { ok: false as const };
  }
}

/* --------------------------------- talent -------------------------------- */

export async function listJobsAction(): Promise<JobPost[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listJobs(ws);
  } catch {
    return [];
  }
}

export async function createJobAction(input: JobInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createJob(ws, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the job." };
  }
}

export async function updateJobAction(id: string, patch: Partial<JobInput>) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await updateJob(ws, id, patch);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the job." };
  }
}

export async function setJobStatusAction(id: string, status: "draft" | "open" | "closed") {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await setJobStatus(ws, id, status);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't update the job." };
  }
}

export async function deleteJobAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteJob(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/** AI-draft a job description from the company brief. */
export async function draftJobAction(input: {
  title: string;
  location?: string;
  employmentType?: EmploymentType;
  notes?: string;
}): Promise<{ ok: true; draft: JobDraft } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  if (!input.title.trim()) return { ok: false, error: "Give the role a title first." };
  try {
    const draft = await draftJob(ws, input);
    return { ok: true, draft };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't draft the job." };
  }
}

/** The workspace's default HR/compliance statement (pre-fills new roles). */
export async function getWorkspaceComplianceAction(): Promise<{ compliance: string }> {
  const user = await getCurrentUser();
  if (!user) return { compliance: "" };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { compliance: "" };
  try {
    return { compliance: (await getWorkspaceCompliance(ws)) ?? "" };
  } catch {
    return { compliance: "" };
  }
}

export async function setWorkspaceComplianceAction(value: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await setWorkspaceCompliance(ws, value);
  } catch {
    return { ok: false as const };
  }
}

/** The public careers-board link for this workspace (null until a job is opened). */
export async function getCareersLinkAction(): Promise<{ slug: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { slug: null };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { slug: null };
  try {
    return { slug: await getCareersSlug(ws) };
  } catch {
    return { slug: null };
  }
}

export async function listApplicationsAction(jobId: string): Promise<Application[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listApplications(ws, jobId);
  } catch {
    return [];
  }
}

export async function moveApplicationStageAction(id: string, stage: ApplicationStage) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await moveApplicationStage(ws, id, stage);
  } catch {
    return { ok: false as const };
  }
}

/** A short-lived signed URL to view a candidate's résumé. */
export async function getResumeUrlAction(applicationId: string): Promise<{ url: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { url: null };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { url: null };
  try {
    return { url: await getApplicationResumeUrl(ws, applicationId) };
  } catch {
    return { url: null };
  }
}

/** AI-screen one application (fit score + strengths/concerns + recommend). */
export async function screenApplicationAction(applicationId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await screenApplication(ws, applicationId);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Screening failed." };
  }
}

/** Scout candidate leads for a job via live web research. */
export async function scoutForJobAction(
  jobId: string,
  keywords?: string,
): Promise<{ ok: boolean; leads: ScoutLead[]; configured: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, leads: [], configured: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, leads: [], configured: false, error: "No workspace." };
  try {
    const r = await scoutForJob(ws, jobId, keywords);
    return r.ok
      ? { ok: true, leads: r.leads, configured: r.configured }
      : { ok: false, leads: [], configured: false, error: r.error };
  } catch (e) {
    return { ok: false, leads: [], configured: false, error: e instanceof Error ? e.message : "Scouting failed." };
  }
}

/** Draft a recruiting-outreach message for a sourced lead (to copy/send). */
export async function draftScoutOutreachAction(
  jobId: string,
  lead: { name: string; headline: string },
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await draftScoutOutreach(ws, jobId, lead, displayName(user));
    return r.ok ? { ok: true, message: r.message } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't draft outreach." };
  }
}

/** Schedule an interview (Google Calendar invite to the candidate + optional Zoom). */
export async function scheduleInterviewAction(applicationId: string, whenISO: string, durationMin?: number) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await scheduleInterview(ws, applicationId, { whenISO, durationMin });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't schedule the interview." };
  }
}

/** Draft a rejection or interview-invite email for a candidate → Email Manager. */
export async function draftCandidateEmailAction(applicationId: string, kind: "rejection" | "interview") {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await draftCandidateEmail(ws, applicationId, kind, displayName(user), scopeUserId);
    return r.ok ? { ok: true as const, draftId: r.draftId } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the email." };
  }
}

/** AI-screen all not-yet-scored applications for a job. */
export async function screenJobApplicantsAction(jobId: string): Promise<{ screened: number }> {
  const user = await getCurrentUser();
  if (!user) return { screened: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { screened: 0 };
  try {
    return await screenJobApplicants(ws, jobId, { onlyUnscored: true });
  } catch {
    return { screened: 0 };
  }
}

/* -------------------------------- marketing ------------------------------ */

export async function listCampaignsAction(): Promise<MarketingCampaign[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listCampaigns(ws);
  } catch {
    return [];
  }
}

export async function createCampaignAction(input: CampaignInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createCampaign(ws, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the campaign." };
  }
}

/** Create a campaign + draft one targeted post per selected channel. */
export async function planCampaignAction(input: {
  name: string;
  objective: string;
  channels: MarketingChannel[];
  startISO?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await planAndCreateCampaign(ws, input);
    return r.ok ? { ok: true as const, campaignId: r.campaign.id, items: r.items } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't plan the campaign." };
  }
}

/** Guided generation step 1 — suggest angles for one channel's post. */
export async function suggestPostAnglesAction(
  campaignId: string,
  channel: MarketingChannel,
): Promise<{ ok: boolean; angles?: MarketingAngle[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await suggestPostAngles(ws, campaignId, channel);
    return r.ok ? { ok: true, angles: r.angles } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't suggest angles." };
  }
}

/** Guided generation step 2 — draft one post for a channel + optional direction
 *  (preview only; the client saves it via createMarketingItemAction). */
export async function draftCampaignPostAction(
  campaignId: string,
  channel: MarketingChannel,
  direction?: string,
): Promise<{ ok: boolean; title?: string; body_md?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await draftCampaignPost(ws, campaignId, channel, direction);
    return r.ok ? { ok: true, title: r.title, body_md: r.body_md } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't draft the post." };
  }
}

export async function updateCampaignAction(id: string, patch: Partial<CampaignInput>) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateCampaign(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteCampaignAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteCampaign(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function listMarketingItemsAction(campaignId?: string): Promise<MarketingItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listItems(ws, campaignId ? { campaignId } : {});
  } catch {
    return [];
  }
}

export async function createMarketingItemAction(input: ItemInput) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await createItem(ws, input);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the item." };
  }
}

export async function updateMarketingItemAction(
  id: string,
  patch: { title?: string; body_md?: string; image_url?: string | null; campaign_id?: string | null },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateItem(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteMarketingItemAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteItem(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/** Schedule an item (X → social task, blog → draft page + publish_at, linkedin → reminder). */
export async function scheduleMarketingItemAction(id: string, whenISO: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await scheduleItem(ws, id, whenISO, { name: displayName(user) });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't schedule the item." };
  }
}

/** Publish an item now (X posts, blog goes live, linkedin marked posted). */
export async function publishMarketingItemAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await publishItemNow(ws, id, { name: displayName(user), email: user.email ?? "" });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't publish the item." };
  }
}

/** Mark a manual (LinkedIn) item posted / not posted. */
export async function setMarketingItemPostedAction(id: string, posted: boolean) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await setItemPosted(ws, id, posted);
  } catch {
    return { ok: false as const };
  }
}

/** Generate one post per requested channel for a campaign. */
export async function generateCampaignPostsAction(campaignId: string, channels: MarketingChannel[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await generateCampaignPosts(ws, campaignId, channels);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't generate posts." };
  }
}

/** Run the Growth Marketer on a marketing item (same boost as tweets). */
export async function growthBoostMarketingItemAction(
  id: string,
): Promise<{ ok: boolean; result?: GrowthBoostResult; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await growthBoostMarketingItem(ws, id);
    return r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't run the growth marketer." };
  }
}

/* ---------------------------- quotes / sourcing -------------------------- */

export async function listQuoteRequestsAction(): Promise<QuoteRequest[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listQuoteRequests(ws);
  } catch {
    return [];
  }
}

export async function createQuoteRequestAction(input: { title: string; spec?: string; target_count?: number }) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await createQuoteRequest(ws, input);
    return r.ok ? { ok: true as const, requestId: r.request.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the request." };
  }
}

export async function updateQuoteRequestAction(
  id: string,
  patch: { title?: string; spec?: string; target_count?: number; status?: QuoteRequestStatus },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateQuoteRequest(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteQuoteRequestAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteQuoteRequest(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function listSuppliersAction(requestId: string): Promise<QuoteSupplier[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listSuppliers(ws, requestId);
  } catch {
    return [];
  }
}

export async function addSupplierAction(
  requestId: string,
  input: { company: string; website?: string | null; contact_email?: string | null; contact_url?: string | null },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await addSupplier(ws, requestId, input);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the supplier." };
  }
}

export async function updateSupplierAction(
  id: string,
  patch: {
    company?: string;
    website?: string | null;
    contact_email?: string | null;
    contact_url?: string | null;
    contact_method?: SupplierContactMethod;
    status?: SupplierStatus;
    note?: string;
    quote_price?: string;
    quote_lead_time?: string;
    quote_notes?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateSupplier(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteSupplierAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteSupplier(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/** Research suppliers for a request (Claude web search/fetch → Tavily fallback). */
export async function sourceSuppliersAction(
  requestId: string,
): Promise<{ ok: boolean; added?: number; configured?: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await sourceSuppliers(ws, requestId);
    return r.ok ? { ok: true, added: r.added, configured: r.configured } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sourcing failed." };
  }
}

/** Draft an RFQ email for one supplier → Email Manager. */
export async function draftRfqAction(supplierId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await draftRfq(ws, supplierId, displayName(user), scopeUserId);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the RFQ." };
  }
}

/** Draft RFQs for every supplier with an email + no draft yet. */
export async function draftAllRfqsAction(requestId: string): Promise<{ drafted: number }> {
  const user = await getCurrentUser();
  if (!user) return { drafted: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { drafted: 0 };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await draftAllRfqs(ws, requestId, displayName(user), scopeUserId);
  } catch {
    return { drafted: 0 };
  }
}

/** Generate paste-ready RFQ text for a form-only supplier (nothing is sent). */
export async function composeRfqTextAction(
  supplierId: string,
): Promise<{ ok: boolean; subject?: string; body?: string; contact_url?: string | null; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await composeRfqText(ws, supplierId, displayName(user));
    return r.ok
      ? { ok: true, subject: r.subject, body: r.body, contact_url: r.contact_url }
      : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't compose the RFQ." };
  }
}

/* --------------------------- outreach / campaigns ------------------------ */

export async function listOutreachCampaignsAction(): Promise<OutreachCampaign[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listOutreachCampaigns(ws);
  } catch {
    return [];
  }
}

export async function createOutreachCampaignAction(input: {
  title: string;
  description?: string;
  target_roles?: string;
  target_count?: number;
  auto_find_emails?: boolean;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await createOutreachCampaign(ws, input);
    return r.ok ? { ok: true as const, campaignId: r.campaign.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the campaign." };
  }
}

export async function updateOutreachCampaignAction(
  id: string,
  patch: {
    title?: string;
    description?: string;
    target_roles?: string;
    target_count?: number;
    auto_find_emails?: boolean;
    status?: OutreachCampaignStatus;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateOutreachCampaign(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteOutreachCampaignAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteOutreachCampaign(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function listContactsAction(campaignId: string): Promise<OutreachContact[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await listContacts(ws, campaignId);
  } catch {
    return [];
  }
}

export async function addContactAction(
  campaignId: string,
  input: {
    company: string;
    website?: string | null;
    person_name?: string | null;
    title?: string | null;
    contact_email?: string | null;
    contact_url?: string | null;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await addContact(ws, campaignId, input);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the contact." };
  }
}

export async function updateContactAction(
  id: string,
  patch: {
    company?: string;
    website?: string | null;
    person_name?: string;
    title?: string;
    contact_email?: string | null;
    contact_url?: string | null;
    contact_method?: OutreachContactMethod;
    status?: OutreachStatus;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await updateContact(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function deleteContactAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await deleteContact(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/** Research companies + decision-makers for a campaign (Claude web search/fetch). */
export async function sourceContactsAction(
  campaignId: string,
): Promise<{ ok: boolean; added?: number; configured?: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await sourceContacts(ws, campaignId);
    return r.ok ? { ok: true, added: r.added, configured: r.configured } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Sourcing failed." };
  }
}

/** Draft an outreach email for one contact → Email Manager. */
export async function draftOutreachAction(contactId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await draftOutreach(ws, contactId, displayName(user), scopeUserId);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the outreach email." };
  }
}

/** Draft outreach for every contact with an email + no draft yet. */
export async function draftAllOutreachAction(campaignId: string): Promise<{ drafted: number }> {
  const user = await getCurrentUser();
  if (!user) return { drafted: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { drafted: 0 };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await draftAllOutreach(ws, campaignId, displayName(user), scopeUserId);
  } catch {
    return { drafted: 0 };
  }
}

/** Find a real email for one contact via Hunter (name + company domain). */
export async function findContactEmailAction(
  contactId: string,
): Promise<{ ok: boolean; email?: string | null; score?: number | null; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await findContactEmail(ws, contactId);
    return r.ok ? { ok: true, email: r.email, score: r.score } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't search for an email." };
  }
}

/** Generate paste-ready outreach text for a profile-only contact (nothing is sent). */
export async function composeOutreachTextAction(
  contactId: string,
): Promise<{ ok: boolean; subject?: string; body?: string; contact_url?: string | null; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await composeOutreachText(ws, contactId, displayName(user));
    return r.ok
      ? { ok: true, subject: r.subject, body: r.body, contact_url: r.contact_url }
      : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't compose the outreach message." };
  }
}

/** Bulk-schedule a campaign's drafted emails to send at a time (optionally staggered). */
export async function scheduleCampaignOutreachAction(campaignId: string, whenISO: string, staggerMinutes: number) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await scheduleCampaignOutreach(ws, campaignId, whenISO, staggerMinutes, scopeUserId);
    return r.ok
      ? { ok: true as const, scheduled: r.scheduled, firstAt: r.firstAt, lastAt: r.lastAt }
      : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't schedule the send." };
  }
}

/** Cancel the scheduled send for every draft in a campaign. */
export async function cancelCampaignScheduleAction(campaignId: string): Promise<{ cancelled: number }> {
  const user = await getCurrentUser();
  if (!user) return { cancelled: 0 };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { cancelled: 0 };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    return await cancelCampaignSchedule(ws, campaignId, scopeUserId);
  } catch {
    return { cancelled: 0 };
  }
}

/** Schedule state for a campaign — drafts present, how many scheduled, next send. */
export async function campaignScheduleInfoAction(
  campaignId: string,
): Promise<{ drafted: number; scheduled: number; nextAt: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { drafted: 0, scheduled: 0, nextAt: null };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { drafted: 0, scheduled: 0, nextAt: null };
  try {
    return await campaignScheduleInfo(ws, campaignId);
  } catch {
    return { drafted: 0, scheduled: 0, nextAt: null };
  }
}

/** Hunter credit snapshot for the spend chip (searches + verifications remaining). */
export async function hunterCreditsAction(): Promise<HunterCredits> {
  const off: HunterCredits = {
    configured: false,
    searches_used: null,
    searches_available: null,
    verifications_used: null,
    verifications_available: null,
  };
  const user = await getCurrentUser();
  if (!user) return off;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return off;
  try {
    return await getHunterCredits();
  } catch {
    return off;
  }
}

/** Direct lookup — list the real people + emails Hunter has for a company/domain. */
export async function domainSearchAction(input: {
  domain?: string | null;
  company?: string | null;
  department?: string | null;
  seniority?: string | null;
}): Promise<{ ok: boolean; people?: OutreachDomainPerson[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await searchDomainPeople(input);
    return r.ok ? { ok: true, people: r.people } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lookup failed." };
  }
}

/** Add selected Domain-Search people as contacts in a campaign. */
export async function addContactsFromDomainAction(
  campaignId: string,
  input: { company: string; website: string | null; people: OutreachDomainPerson[] },
): Promise<{ ok: boolean; added?: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await addContactsFromDomain(ws, campaignId, input);
    return r.ok ? { ok: true, added: r.added } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't add contacts." };
  }
}

/** Verify a contact's email deliverability on demand (Hunter Email Verifier). */
export async function verifyContactEmailAction(
  contactId: string,
): Promise<{ ok: boolean; status?: string | null; score?: number | null; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await verifyContactEmail(ws, contactId);
    return r.ok ? { ok: true, status: r.status, score: r.score } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't verify the email." };
  }
}

/* ---------------------------------- CRM ---------------------------------- */

export async function crmListCompaniesAction(type?: CrmRelationshipType): Promise<CrmCompany[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmListCompanies(ws, type ? { type } : undefined);
  } catch {
    return [];
  }
}

export async function crmGetCompanyAction(id: string): Promise<CrmCompany | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await crmGetCompany(ws, id);
  } catch {
    return null;
  }
}

export async function crmCreateCompanyAction(input: {
  name: string;
  domain?: string | null;
  website?: string | null;
  industry?: string;
  size?: string;
  relationship_type?: CrmRelationshipType;
  note?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await crmCreateCompany(ws, input);
    return r.ok ? { ok: true as const, companyId: r.company.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the company." };
  }
}

export async function crmUpdateCompanyAction(
  id: string,
  patch: {
    name?: string;
    domain?: string | null;
    website?: string | null;
    industry?: string;
    size?: string;
    relationship_type?: CrmRelationshipType;
    status?: string;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmUpdateCompany(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function crmDeleteCompanyAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmDeleteCompany(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function crmListContactsAction(companyId?: string): Promise<CrmContact[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmListContacts(ws, companyId ? { companyId } : undefined);
  } catch {
    return [];
  }
}

export async function crmGetContactAction(id: string): Promise<CrmContact | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await crmGetContact(ws, id);
  } catch {
    return null;
  }
}

export async function crmCreateContactAction(input: {
  name: string;
  company_id?: string | null;
  title?: string;
  email?: string | null;
  phone?: string;
  linkedin_url?: string | null;
  note?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await crmCreateContact(ws, input);
    return r.ok ? { ok: true as const, contactId: r.contact.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the contact." };
  }
}

export async function crmUpdateContactAction(
  id: string,
  patch: {
    name?: string;
    company_id?: string | null;
    title?: string;
    email?: string | null;
    phone?: string;
    linkedin_url?: string | null;
    status?: string;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmUpdateContact(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function crmDeleteContactAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmDeleteContact(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function crmListDealsAction(): Promise<CrmDeal[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmListDeals(ws);
  } catch {
    return [];
  }
}

export async function crmGetDealAction(id: string): Promise<CrmDeal | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await crmGetDeal(ws, id);
  } catch {
    return null;
  }
}

export async function crmCreateDealAction(input: {
  company_id: string;
  title: string;
  amount?: number | null;
  currency?: string;
  stage?: CrmDealStage;
  pipeline_id?: string | null;
  primary_contact_id?: string | null;
  close_date?: string | null;
  probability?: number | null;
  note?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await crmCreateDeal(ws, input);
    return r.ok ? { ok: true as const, dealId: r.deal.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the deal." };
  }
}

export async function crmUpdateDealAction(
  id: string,
  patch: {
    title?: string;
    amount?: number | null;
    currency?: string;
    stage?: CrmDealStage;
    pipeline_id?: string | null;
    primary_contact_id?: string | null;
    company_id?: string;
    close_date?: string | null;
    probability?: number | null;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmUpdateDeal(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function crmDeleteDealAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmDeleteDeal(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function crmListActivitiesAction(scope: {
  contact_id?: string;
  deal_id?: string;
  company_id?: string;
}): Promise<CrmActivity[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmListActivities(ws, scope);
  } catch {
    return [];
  }
}

/** Log a manual note (or other activity type) to a contact / deal / company. */
export async function crmLogNoteAction(
  scope: { contact_id?: string; deal_id?: string; company_id?: string },
  text: string,
  type: CrmActivityType = "note",
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  if (!text.trim()) return { ok: false as const };
  try {
    await crmLogActivity(ws, {
      type,
      summary: text.trim().slice(0, 140),
      body: text.trim(),
      source: "manual",
      contact_id: scope.contact_id ?? null,
      deal_id: scope.deal_id ?? null,
      company_id: scope.company_id ?? null,
    });
    return { ok: true as const };
  } catch {
    return { ok: false as const };
  }
}

/** Promote an Outreach contact into the CRM (company + contact + timeline entry). */
export async function crmPromoteOutreachAction(
  outreachContactId: string,
): Promise<{ ok: boolean; contactId?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await crmPromoteOutreach(ws, outreachContactId);
    return r.ok ? { ok: true, contactId: r.contactId } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't add to CRM." };
  }
}

/** Import HubSpot companies + contacts + open deals into the native CRM (idempotent). */
export async function crmImportHubSpotAction(): Promise<{
  ok: boolean;
  companies?: number;
  contacts?: number;
  deals?: number;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await crmImportFromHubSpot(ws);
    return r.ok ? { ok: true, companies: r.companies, contacts: r.contacts, deals: r.deals } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Import failed." };
  }
}

export async function crmForecastAction(): Promise<CrmForecast | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return null;
  try {
    return await crmGetForecast(ws);
  } catch {
    return null;
  }
}

export async function crmListPipelinesAction(): Promise<CrmPipeline[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmListPipelines(ws);
  } catch {
    return [];
  }
}

export async function crmCreatePipelineAction(input: {
  name: string;
  stages?: { key?: string; label: string; kind?: CrmStageKind }[];
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await crmCreatePipeline(ws, input);
    return r.ok ? { ok: true as const, pipelineId: r.pipeline.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the pipeline." };
  }
}

export async function crmUpdatePipelineAction(
  id: string,
  patch: { name?: string; stages?: { key?: string; label: string; kind?: CrmStageKind }[] },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await crmUpdatePipeline(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function crmDeletePipelineAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    return await crmDeletePipeline(ws, id);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't delete." };
  }
}

/* ------------------------------- fundraise ------------------------------- */

export async function frListRoundsAction(): Promise<FundraiseRound[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await frListRounds(ws);
  } catch {
    return [];
  }
}

export async function frCreateRoundAction(input: {
  name: string;
  target_amount?: number | null;
  valuation?: number | null;
  close_date?: string | null;
  note?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await frCreateRound(ws, input);
    return r.ok ? { ok: true as const, roundId: r.round.id } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't create the round." };
  }
}

export async function frUpdateRoundAction(
  id: string,
  patch: {
    name?: string;
    target_amount?: number | null;
    valuation?: number | null;
    status?: FundraiseRoundStatus;
    close_date?: string | null;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frUpdateRound(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function frDeleteRoundAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frDeleteRound(ws, id);
  } catch {
    return { ok: false as const };
  }
}

export async function frListInvestorsAction(roundId: string): Promise<FundraiseInvestor[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await frListInvestors(ws, roundId);
  } catch {
    return [];
  }
}

export async function frCreateInvestorAction(input: {
  round_id: string;
  name: string;
  stage?: FundraiseStage;
  check_amount?: number | null;
  is_lead?: boolean;
  note?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await frCreateInvestor(ws, input);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the investor." };
  }
}

export async function frUpdateInvestorAction(
  id: string,
  patch: {
    name?: string;
    stage?: FundraiseStage;
    check_amount?: number | null;
    is_lead?: boolean;
    last_contact_date?: string | null;
    needs_followup?: boolean;
    note?: string;
    contact_id?: string | null;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frUpdateInvestor(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function frDeleteInvestorAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frDeleteInvestor(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/**
 * Import a parsed VC sheet (header row + data rows of cells) into a round's pipeline.
 * dryRun=true returns a preview (new/update/skip counts) without writing. Mirrors to CRM.
 */
export async function frImportInvestorsAction(
  roundId: string,
  cells: string[][],
  opts?: { dryRun?: boolean },
): Promise<FrImportResult> {
  const fail = (error: string): FrImportResult => ({ ok: false, dryRun: opts?.dryRun ?? false, error, total: 0, created: 0, updated: 0, skipped: 0, rows: [], unmapped: [] });
  const user = await getCurrentUser();
  if (!user) return fail("Not authenticated.");
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return fail("No workspace.");
  try {
    return await frImportInvestors(ws, roundId, cells, { dryRun: opts?.dryRun ?? false });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Import failed.");
  }
}

/* ----------------------- fundraise warm intros ----------------------- */

export async function frListIntroPathsAction(investorId: string): Promise<FundraiseIntroPath[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await frListIntroPaths(ws, investorId);
  } catch {
    return [];
  }
}

/** AI-research this VC's portfolio for the companies closest to us + their founders. */
export async function frResearchIntroPathsAction(investorId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await frResearchIntroPaths(ws, investorId, { count: 3 });
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Research failed." };
  }
}

export async function frAddIntroPathAction(
  investorId: string,
  input: {
    portfolio_company: string;
    portfolio_domain?: string | null;
    founder_name?: string;
    founder_title?: string;
    founder_email?: string | null;
    linkedin_url?: string | null;
    relevance?: string;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const r = await frAddIntroPath(ws, investorId, input);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't add the path." };
  }
}

export async function frUpdateIntroPathAction(
  id: string,
  patch: {
    portfolio_company?: string;
    portfolio_domain?: string | null;
    founder_name?: string;
    founder_title?: string;
    founder_email?: string | null;
    linkedin_url?: string | null;
    relevance?: string;
    status?: FundraiseIntroStatus;
    note?: string;
  },
) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frUpdateIntroPath(ws, id, patch);
  } catch {
    return { ok: false as const };
  }
}

export async function frDeleteIntroPathAction(id: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const };
  try {
    return await frDeleteIntroPath(ws, id);
  } catch {
    return { ok: false as const };
  }
}

/** Resolve the founder's email via Hunter (confidence-gated). */
export async function frScoutFounderEmailAction(introPathId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await frScoutFounderEmail(ws, introPathId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Email lookup failed." };
  }
}

/** Draft the warm-intro "short call" email to the founder → Email Manager (never sends). */
export async function frRequestIntroAction(introPathId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await frRequestIntro(ws, introPathId, displayName(user), scopeUserId);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the intro request." };
  }
}

/** Draft a short, human LinkedIn connection note for a founder (≤300 chars) — you copy & send. */
export async function frDraftLinkedInNoteAction(introPathId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await frDraftLinkedInNote(ws, introPathId, displayName(user));
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the note." };
  }
}

export async function crmStaleDealsAction(): Promise<CrmDeal[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return [];
  try {
    return await crmStaleDeals(ws, 14);
  } catch {
    return [];
  }
}

/** Draft a contextual follow-up for a deal → Email Manager (never auto-sends). */
export async function crmDraftFollowupAction(dealId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    const { scopeUserId } = await getViewer(user.id, ws);
    const r = await crmDraftDealFollowup(ws, dealId, displayName(user), scopeUserId);
    return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Couldn't draft the follow-up." };
  }
}

/** Enrich a company from the live web (fills empty fields). */
export async function crmEnrichCompanyAction(companyId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false as const, error: "No workspace." };
  try {
    return await crmEnrichCompanyInfo(ws, companyId);
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Enrichment failed." };
  }
}

/** Find a CRM contact's email via Hunter (name + company domain). */
export async function crmFindContactEmailAction(
  contactId: string,
): Promise<{ ok: boolean; email?: string | null; score?: number | null; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Not authenticated." };
  const ws = await workspaceIdForUser(user.id);
  if (!ws) return { ok: false, error: "No workspace." };
  try {
    const r = await crmFindContactEmail(ws, contactId);
    return r.ok ? { ok: true, email: r.email, score: r.score } : { ok: false, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't search for an email." };
  }
}
