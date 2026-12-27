-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'CONTENT_STRATEGIST', 'LEAD_SCRIPTWRITER', 'SCRIPTWRITER', 'COPYWRITER', 'DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'ASSISTANT_CAMERA', 'LIGHTING_TECHNICIAN', 'PRODUCTION_ASSISTANT', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER', 'QC_REVIEWER', 'SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT', 'WEB_DEVELOPER');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('WEBSITE', 'VIDEO_PRODUCTION');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('DISCOVERY', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'ON_HOLD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "DeliverableStatus" AS ENUM ('IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION', 'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY', 'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS', 'QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION', 'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED', 'DELIVERED', 'ARCHIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VideoCategory" AS ENUM ('FOOD_SOCIAL_REEL', 'RESTAURANT_PROMO', 'BUSINESS_PROMO', 'PROPERTY_WALKTHROUGH', 'PRODUCT_AD', 'CORPORATE_BRAND_FILM', 'EVENT_COVERAGE', 'PERSONAL_BRAND', 'TESTIMONIAL', 'OTHER');

-- CreateEnum
CREATE TYPE "VersionReviewStatus" AS ENUM ('PENDING_INTERNAL', 'INTERNAL_REJECTED', 'PENDING_CLIENT', 'CLIENT_REJECTED', 'APPROVED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "ShootStatus" AS ENUM ('PLANNED', 'SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "ScopeChangeType" AS ENUM ('ADDITIONAL_DELIVERABLES', 'PACKAGE_CHANGE', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('VIDEOGRAPHER', 'EDITOR_FREELANCER', 'TRAVEL_FUEL', 'EQUIPMENT_RENTAL', 'LOCATION_FEE', 'MUSIC_LICENCE', 'OTHER');

-- CreateEnum
CREATE TYPE "MediaAssetKind" AS ENUM ('ORIGINAL_FOOTAGE', 'PROXY', 'MUSIC', 'IMAGE', 'SCRIPT', 'PREVIEW_EXPORT', 'FINAL_EXPORT', 'CLIENT_REFERENCE');

-- CreateTable
CREATE TABLE "EmployeeRole" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CLIENT_MANAGER',
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "phone" TEXT,
    "title" TEXT,
    "department" TEXT,
    "employmentStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3),
    "avatarUrl" TEXT,
    "teamLeadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "businessCategory" TEXT NOT NULL DEFAULT 'Other',
    "contactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "address" TEXT,
    "logoUrl" TEXT,
    "brandColors" TEXT,
    "brandGuidelines" TEXT,
    "socialLinks" TEXT,
    "website" TEXT,
    "location" TEXT,
    "communicationNotes" TEXT,
    "billingEmail" TEXT,
    "billingAddress" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userType" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userType" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SiteEnquiry" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "companyName" TEXT,
    "service" TEXT NOT NULL,
    "market" TEXT,
    "budget" TEXT,
    "timeline" TEXT,
    "message" TEXT NOT NULL,
    "contactMethod" TEXT NOT NULL DEFAULT 'NO_PREFERENCE',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "convertedContactId" TEXT,
    "handledById" TEXT,
    "notes" TEXT,
    "lastContactedAt" TIMESTAMP(3),
    "nextFollowUpAt" TIMESTAMP(3),
    "emailStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "emailError" TEXT,
    "emailSentAt" TIMESTAMP(3),
    "emailAttempts" INTEGER NOT NULL DEFAULT 0,
    "emailLastAttemptAt" TIMESTAMP(3),
    "emailMessageId" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "division" TEXT NOT NULL DEFAULT 'WEB',
    "summary" TEXT NOT NULL,
    "description" TEXT,
    "thumbnailUrl" TEXT,
    "mediaUrl" TEXT,
    "projectUrl" TEXT,
    "embeddable" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "clientId" TEXT NOT NULL,
    "managerId" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'DISCOVERY',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "brief" TEXT,
    "notes" TEXT,
    "startDate" TIMESTAMP(3),
    "targetDate" TIMESTAMP(3),
    "agreedPrice" DOUBLE PRECISION,
    "budget" DOUBLE PRECISION,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "projectId" TEXT,
    "assigneeId" TEXT,
    "createdById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "dueDate" TIMESTAMP(3),
    "isMaintenance" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskComment" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meeting" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clientId" TEXT,
    "projectId" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "company" TEXT,
    "jobTitle" TEXT,
    "clientId" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userType" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "projectId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issuedAt" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoPackage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "businessCategory" TEXT NOT NULL DEFAULT 'Other',
    "videoCount" INTEGER NOT NULL DEFAULT 0,
    "photoDeliverables" TEXT,
    "shootSessions" INTEGER NOT NULL DEFAULT 1,
    "shootDurationHours" DOUBLE PRECISION,
    "revisionRounds" INTEGER NOT NULL DEFAULT 1,
    "deliverableFormats" TEXT,
    "turnaroundDays" INTEGER,
    "licensingTerms" TEXT,
    "additionalWorkTerms" TEXT,
    "price" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deliverableTemplate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoProject" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "businessCategory" TEXT NOT NULL DEFAULT 'Other',
    "creativeDirection" TEXT,
    "campaignObjective" TEXT,
    "targetAudience" TEXT,
    "distributionPlatforms" TEXT,
    "targetFormats" TEXT,
    "shootLocations" TEXT,
    "packageId" TEXT,
    "packageNameSnapshot" TEXT,
    "agreedVideoCount" INTEGER NOT NULL,
    "revisionAllowance" INTEGER NOT NULL DEFAULT 1,
    "contractNotes" TEXT,
    "clientVisibleNotes" TEXT,
    "periodLabel" TEXT,
    "periodStart" TIMESTAMP(3),
    "duplicatedFromId" TEXT,
    "contentManagerId" TEXT,
    "leadDopId" TEXT,
    "leadEditorId" TEXT,
    "socialManagerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoDeliverable" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "videoProjectId" TEXT NOT NULL,
    "number" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "VideoCategory" NOT NULL DEFAULT 'OTHER',
    "status" "DeliverableStatus" NOT NULL DEFAULT 'IDEA',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "targetPlatform" TEXT,
    "aspectRatio" TEXT,
    "targetDurationSec" INTEGER,
    "videographerId" TEXT,
    "editorId" TEXT,
    "writerId" TEXT,
    "dopId" TEXT,
    "photographerId" TEXT,
    "qcReviewerId" TEXT,
    "socialManagerId" TEXT,
    "plannedShootDate" TIMESTAMP(3),
    "actualShootDate" TIMESTAMP(3),
    "shootCompletedAt" TIMESTAMP(3),
    "footageReceivedAt" TIMESTAMP(3),
    "footageBackupVerified" BOOLEAN NOT NULL DEFAULT false,
    "revisionCount" INTEGER NOT NULL DEFAULT 0,
    "revisionAllowance" INTEGER NOT NULL DEFAULT 1,
    "deadline" TIMESTAMP(3),
    "blockers" TEXT,
    "internalNotes" TEXT,
    "clientNotes" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "deliveredById" TEXT,
    "deliveryReference" TEXT,
    "replacesId" TEXT,
    "cancelReason" TEXT,
    "isReplacement" BOOLEAN NOT NULL DEFAULT false,
    "currentVersionNumber" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" TIMESTAMP(3),
    "lockedReason" TEXT,
    "lockedVersionId" TEXT,
    "reopenedAt" TIMESTAMP(3),
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoDeliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreativeBriefVersion" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "approvalStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreativeBriefVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoVersion" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "previewReference" TEXT,
    "uploadedById" TEXT,
    "uploadedByName" TEXT,
    "changeSummary" TEXT,
    "reviewStatus" "VersionReviewStatus" NOT NULL DEFAULT 'PENDING_INTERNAL',
    "internalReviewerId" TEXT,
    "internalFeedback" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VideoVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VersionComment" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "authorType" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "timecode" TEXT,
    "body" TEXT NOT NULL,
    "onBehalfOfClient" BOOLEAN NOT NULL DEFAULT false,
    "recordedByName" TEXT,
    "reviewTokenId" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VersionComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShootSession" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/London',
    "address" TEXT,
    "locationNotes" TEXT,
    "managerId" TEXT,
    "status" "ShootStatus" NOT NULL DEFAULT 'PLANNED',
    "clientContact" TEXT,
    "accessArrangements" TEXT,
    "callSheetNotes" TEXT,
    "transportNotes" TEXT,
    "budgetedTravelCost" DOUBLE PRECISION,
    "actualCost" DOUBLE PRECISION,
    "attendanceNotes" TEXT,
    "completionNotes" TEXT,
    "incidentNotes" TEXT,
    "rescheduleReason" TEXT,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShootSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShootAssignment" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "crewRole" TEXT NOT NULL,
    "notes" TEXT,

    CONSTRAINT "ShootAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShootDeliverable" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,

    CONSTRAINT "ShootDeliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "serial" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentReservation" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectScopeChange" (
    "id" TEXT NOT NULL,
    "videoProjectId" TEXT NOT NULL,
    "type" "ScopeChangeType" NOT NULL,
    "description" TEXT NOT NULL,
    "addedVideoCount" INTEGER NOT NULL DEFAULT 0,
    "priceImpact" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "requestedById" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectScopeChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionExpense" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL DEFAULT 'OTHER',
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "incurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "deliverableId" TEXT,
    "kind" "MediaAssetKind" NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "storageKey" TEXT,
    "externalUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REGISTERED',
    "accessScope" TEXT NOT NULL DEFAULT 'INTERNAL',
    "licenseExpiry" TIMESTAMP(3),
    "notes" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialContent" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "instagramCaption" TEXT,
    "youtubeDescription" TEXT,
    "facebookCaption" TEXT,
    "hashtags" TEXT,
    "cta" TEXT,
    "locationTags" TEXT,
    "mentions" TEXT,
    "thumbnailUrl" TEXT,
    "suggestedPostDate" TIMESTAMP(3),
    "suggestedPostTime" TEXT,
    "campaignName" TEXT,
    "platformNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AWAITING_COPY',
    "publishedUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "preparedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialContent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliverableComment" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "authorType" TEXT NOT NULL DEFAULT 'EMPLOYEE',
    "authorRole" TEXT,
    "body" TEXT NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliverableComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliverableStatusHistory" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "changedById" TEXT,
    "changedByName" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliverableStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT,
    "clientId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
    "reference" TEXT,
    "notes" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewShareToken" (
    "id" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "allowDownload" BOOLEAN NOT NULL DEFAULT false,
    "downloadUnlockedById" TEXT,
    "downloadUnlockedAt" TIMESTAMP(3),
    "downloadUnlockReason" TEXT,
    "lastAccessedAt" TIMESTAMP(3),
    "supersededById" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewShareToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proposal" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "rootProposalId" TEXT,
    "enquiryId" TEXT,
    "clientId" TEXT,
    "projectId" TEXT,
    "invoiceId" TEXT,
    "createdById" TEXT,
    "managerId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientEmail" TEXT,
    "clientPhone" TEXT,
    "companyName" TEXT,
    "market" TEXT NOT NULL DEFAULT 'GB',
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "oneTimeSubtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "recurringSubtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxEnabled" BOOLEAN NOT NULL DEFAULT false,
    "taxLabel" TEXT,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grandTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "depositPercent" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "depositAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balanceAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "scope" TEXT,
    "deliverablesSummary" TEXT,
    "timeline" TEXT,
    "revisionTerms" TEXT,
    "paymentTerms" TEXT,
    "additionalTerms" TEXT,
    "internalNotes" TEXT,
    "issueDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "viewedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "acceptedByName" TEXT,
    "acceptedSnapshotHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposalItem" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "catalogItemId" TEXT,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "market" TEXT NOT NULL DEFAULT 'GB',
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'project',
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "lineSubtotal" DOUBLE PRECISION NOT NULL,
    "lineTotal" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProposalItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyServer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "inviteCode" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalaxyServer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyMember" (
    "id" TEXT NOT NULL,
    "serverId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "nickname" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyChannel" (
    "id" TEXT NOT NULL,
    "serverId" TEXT,
    "name" TEXT NOT NULL,
    "topic" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'TEXT',
    "dmKey" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyMessage" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "replyToId" TEXT,
    "attachmentUrl" TEXT,
    "attachmentName" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyReaction" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxyPresence" (
    "employeeId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ONLINE',
    "customStatus" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyPresence_pkey" PRIMARY KEY ("employeeId")
);

-- CreateTable
CREATE TABLE "GalaxyVoiceParticipant" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "employeeRole" TEXT NOT NULL,
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "deafened" BOOLEAN NOT NULL DEFAULT false,
    "videoOn" BOOLEAN NOT NULL DEFAULT false,
    "screenSharing" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastHeartbeatAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxyVoiceParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalaxySignal" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalaxySignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientUser" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppLog" (
    "id" TEXT NOT NULL,
    "clientId" TEXT,
    "invoiceId" TEXT,
    "projectId" TEXT,
    "toPhone" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "messageBody" TEXT NOT NULL,
    "waLink" TEXT,
    "providerMessageId" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeRole_role_idx" ON "EmployeeRole"("role");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeRole_employeeId_role_key" ON "EmployeeRole"("employeeId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_token_key" ON "Session"("token");

-- CreateIndex
CREATE INDEX "Session_userId_userType_idx" ON "Session"("userId", "userType");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_token_key" ON "PasswordResetToken"("token");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_userType_idx" ON "PasswordResetToken"("userId", "userType");

-- CreateIndex
CREATE UNIQUE INDEX "SiteEnquiry_reference_key" ON "SiteEnquiry"("reference");

-- CreateIndex
CREATE INDEX "SiteEnquiry_status_createdAt_idx" ON "SiteEnquiry"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PortfolioItem_published_featured_idx" ON "PortfolioItem"("published", "featured");

-- CreateIndex
CREATE UNIQUE INDEX "Project_reference_key" ON "Project"("reference");

-- CreateIndex
CREATE INDEX "Project_serviceType_status_idx" ON "Project"("serviceType", "status");

-- CreateIndex
CREATE INDEX "Project_clientId_idx" ON "Project"("clientId");

-- CreateIndex
CREATE INDEX "Task_assigneeId_status_idx" ON "Task"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");

-- CreateIndex
CREATE INDEX "TaskComment_taskId_idx" ON "TaskComment"("taskId");

-- CreateIndex
CREATE INDEX "Meeting_startAt_idx" ON "Meeting"("startAt");

-- CreateIndex
CREATE INDEX "Contact_name_idx" ON "Contact"("name");

-- CreateIndex
CREATE INDEX "Notification_userType_userId_readAt_idx" ON "Notification"("userType", "userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE INDEX "Invoice_clientId_status_idx" ON "Invoice"("clientId", "status");

-- CreateIndex
CREATE INDEX "VideoPackage_isActive_idx" ON "VideoPackage"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "VideoProject_projectId_key" ON "VideoProject"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoDeliverable_reference_key" ON "VideoDeliverable"("reference");

-- CreateIndex
CREATE INDEX "VideoDeliverable_videoProjectId_status_idx" ON "VideoDeliverable"("videoProjectId", "status");

-- CreateIndex
CREATE INDEX "VideoDeliverable_editorId_idx" ON "VideoDeliverable"("editorId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_videographerId_idx" ON "VideoDeliverable"("videographerId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_writerId_idx" ON "VideoDeliverable"("writerId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_dopId_idx" ON "VideoDeliverable"("dopId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_photographerId_idx" ON "VideoDeliverable"("photographerId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_qcReviewerId_idx" ON "VideoDeliverable"("qcReviewerId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_socialManagerId_idx" ON "VideoDeliverable"("socialManagerId");

-- CreateIndex
CREATE INDEX "VideoDeliverable_deadline_idx" ON "VideoDeliverable"("deadline");

-- CreateIndex
CREATE INDEX "CreativeBriefVersion_deliverableId_idx" ON "CreativeBriefVersion"("deliverableId");

-- CreateIndex
CREATE UNIQUE INDEX "CreativeBriefVersion_deliverableId_versionNumber_key" ON "CreativeBriefVersion"("deliverableId", "versionNumber");

-- CreateIndex
CREATE INDEX "VideoVersion_deliverableId_reviewStatus_idx" ON "VideoVersion"("deliverableId", "reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "VideoVersion_deliverableId_versionNumber_key" ON "VideoVersion"("deliverableId", "versionNumber");

-- CreateIndex
CREATE INDEX "VersionComment_versionId_idx" ON "VersionComment"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "ShootSession_reference_key" ON "ShootSession"("reference");

-- CreateIndex
CREATE INDEX "ShootSession_projectId_date_idx" ON "ShootSession"("projectId", "date");

-- CreateIndex
CREATE INDEX "ShootSession_date_status_idx" ON "ShootSession"("date", "status");

-- CreateIndex
CREATE INDEX "ShootAssignment_employeeId_idx" ON "ShootAssignment"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "ShootAssignment_sessionId_employeeId_crewRole_key" ON "ShootAssignment"("sessionId", "employeeId", "crewRole");

-- CreateIndex
CREATE UNIQUE INDEX "ShootDeliverable_sessionId_deliverableId_key" ON "ShootDeliverable"("sessionId", "deliverableId");

-- CreateIndex
CREATE INDEX "EquipmentItem_status_idx" ON "EquipmentItem"("status");

-- CreateIndex
CREATE INDEX "EquipmentReservation_itemId_startAt_endAt_idx" ON "EquipmentReservation"("itemId", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "ProjectScopeChange_videoProjectId_status_idx" ON "ProjectScopeChange"("videoProjectId", "status");

-- CreateIndex
CREATE INDEX "ProductionExpense_projectId_idx" ON "ProductionExpense"("projectId");

-- CreateIndex
CREATE INDEX "MediaAsset_projectId_idx" ON "MediaAsset"("projectId");

-- CreateIndex
CREATE INDEX "MediaAsset_deliverableId_idx" ON "MediaAsset"("deliverableId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialContent_deliverableId_key" ON "SocialContent"("deliverableId");

-- CreateIndex
CREATE INDEX "SocialContent_status_idx" ON "SocialContent"("status");

-- CreateIndex
CREATE INDEX "DeliverableComment_deliverableId_idx" ON "DeliverableComment"("deliverableId");

-- CreateIndex
CREATE INDEX "DeliverableStatusHistory_deliverableId_createdAt_idx" ON "DeliverableStatusHistory"("deliverableId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_clientId_idx" ON "Payment"("clientId");

-- CreateIndex
CREATE INDEX "Payment_invoiceId_idx" ON "Payment"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewShareToken_tokenHash_key" ON "ReviewShareToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ReviewShareToken_deliverableId_versionId_idx" ON "ReviewShareToken"("deliverableId", "versionId");

-- CreateIndex
CREATE INDEX "ReviewShareToken_status_expiresAt_idx" ON "ReviewShareToken"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_reference_key" ON "Proposal"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_tokenHash_key" ON "Proposal"("tokenHash");

-- CreateIndex
CREATE INDEX "Proposal_status_createdAt_idx" ON "Proposal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Proposal_enquiryId_idx" ON "Proposal"("enquiryId");

-- CreateIndex
CREATE INDEX "Proposal_clientId_idx" ON "Proposal"("clientId");

-- CreateIndex
CREATE INDEX "ProposalItem_proposalId_idx" ON "ProposalItem"("proposalId");

-- CreateIndex
CREATE UNIQUE INDEX "GalaxyServer_inviteCode_key" ON "GalaxyServer"("inviteCode");

-- CreateIndex
CREATE INDEX "GalaxyServer_isDefault_idx" ON "GalaxyServer"("isDefault");

-- CreateIndex
CREATE INDEX "GalaxyMember_employeeId_idx" ON "GalaxyMember"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "GalaxyMember_serverId_employeeId_key" ON "GalaxyMember"("serverId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "GalaxyChannel_dmKey_key" ON "GalaxyChannel"("dmKey");

-- CreateIndex
CREATE INDEX "GalaxyChannel_serverId_sortOrder_idx" ON "GalaxyChannel"("serverId", "sortOrder");

-- CreateIndex
CREATE INDEX "GalaxyChannel_kind_idx" ON "GalaxyChannel"("kind");

-- CreateIndex
CREATE INDEX "GalaxyMessage_channelId_createdAt_idx" ON "GalaxyMessage"("channelId", "createdAt");

-- CreateIndex
CREATE INDEX "GalaxyMessage_channelId_pinned_idx" ON "GalaxyMessage"("channelId", "pinned");

-- CreateIndex
CREATE INDEX "GalaxyReaction_messageId_idx" ON "GalaxyReaction"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "GalaxyReaction_messageId_employeeId_emoji_key" ON "GalaxyReaction"("messageId", "employeeId", "emoji");

-- CreateIndex
CREATE INDEX "GalaxyVoiceParticipant_channelId_lastHeartbeatAt_idx" ON "GalaxyVoiceParticipant"("channelId", "lastHeartbeatAt");

-- CreateIndex
CREATE UNIQUE INDEX "GalaxyVoiceParticipant_channelId_employeeId_key" ON "GalaxyVoiceParticipant"("channelId", "employeeId");

-- CreateIndex
CREATE INDEX "GalaxySignal_channelId_toId_createdAt_idx" ON "GalaxySignal"("channelId", "toId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClientUser_clientId_key" ON "ClientUser"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientUser_email_key" ON "ClientUser"("email");

-- CreateIndex
CREATE INDEX "ClientUser_clientId_idx" ON "ClientUser"("clientId");

-- CreateIndex
CREATE INDEX "WhatsAppLog_invoiceId_createdAt_idx" ON "WhatsAppLog"("invoiceId", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppLog_clientId_createdAt_idx" ON "WhatsAppLog"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppLog_status_createdAt_idx" ON "WhatsAppLog"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "EmployeeRole" ADD CONSTRAINT "EmployeeRole_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_teamLeadId_fkey" FOREIGN KEY ("teamLeadId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "VideoPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_contentManagerId_fkey" FOREIGN KEY ("contentManagerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_leadDopId_fkey" FOREIGN KEY ("leadDopId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_leadEditorId_fkey" FOREIGN KEY ("leadEditorId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_socialManagerId_fkey" FOREIGN KEY ("socialManagerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_videoProjectId_fkey" FOREIGN KEY ("videoProjectId") REFERENCES "VideoProject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_videographerId_fkey" FOREIGN KEY ("videographerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_dopId_fkey" FOREIGN KEY ("dopId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_photographerId_fkey" FOREIGN KEY ("photographerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_qcReviewerId_fkey" FOREIGN KEY ("qcReviewerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_socialManagerId_fkey" FOREIGN KEY ("socialManagerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDeliverable" ADD CONSTRAINT "VideoDeliverable_replacesId_fkey" FOREIGN KEY ("replacesId") REFERENCES "VideoDeliverable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreativeBriefVersion" ADD CONSTRAINT "CreativeBriefVersion_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoVersion" ADD CONSTRAINT "VideoVersion_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VersionComment" ADD CONSTRAINT "VersionComment_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "VideoVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootSession" ADD CONSTRAINT "ShootSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootSession" ADD CONSTRAINT "ShootSession_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootAssignment" ADD CONSTRAINT "ShootAssignment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ShootSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootAssignment" ADD CONSTRAINT "ShootAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootDeliverable" ADD CONSTRAINT "ShootDeliverable_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ShootSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShootDeliverable" ADD CONSTRAINT "ShootDeliverable_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentReservation" ADD CONSTRAINT "EquipmentReservation_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "EquipmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentReservation" ADD CONSTRAINT "EquipmentReservation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ShootSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectScopeChange" ADD CONSTRAINT "ProjectScopeChange_videoProjectId_fkey" FOREIGN KEY ("videoProjectId") REFERENCES "VideoProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionExpense" ADD CONSTRAINT "ProductionExpense_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialContent" ADD CONSTRAINT "SocialContent_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliverableComment" ADD CONSTRAINT "DeliverableComment_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliverableStatusHistory" ADD CONSTRAINT "DeliverableStatusHistory_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "VideoDeliverable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposalItem" ADD CONSTRAINT "ProposalItem_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalaxyMember" ADD CONSTRAINT "GalaxyMember_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "GalaxyServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalaxyChannel" ADD CONSTRAINT "GalaxyChannel_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "GalaxyServer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalaxyMessage" ADD CONSTRAINT "GalaxyMessage_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "GalaxyChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalaxyReaction" ADD CONSTRAINT "GalaxyReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "GalaxyMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalaxyVoiceParticipant" ADD CONSTRAINT "GalaxyVoiceParticipant_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "GalaxyChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

