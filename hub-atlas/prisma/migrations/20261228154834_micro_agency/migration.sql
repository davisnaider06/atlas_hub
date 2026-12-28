-- CreateEnum
CREATE TYPE "AgencyArea" AS ENUM ('MANAGEMENT', 'MARKETING', 'SALES');

-- CreateEnum
CREATE TYPE "AgencyAgentStatus" AS ENUM ('SETUP', 'ACTIVE', 'PAUSED', 'FAILED');

-- CreateEnum
CREATE TYPE "AgencyTaskStatus" AS ENUM ('TODO', 'DOING', 'WAITING', 'DONE', 'FAILED', 'CANCELED');

-- CreateEnum
CREATE TYPE "AgencyRunStatus" AS ENUM ('RUNNING', 'SUCCESS', 'ERROR');

-- CreateEnum
CREATE TYPE "AgencyDecisionType" AS ENUM ('CUSTOMER', 'STOPPED', 'APPROVAL');

-- CreateEnum
CREATE TYPE "AgencyDecisionStatus" AS ENUM ('OPEN', 'ANSWERED');

-- CreateEnum
CREATE TYPE "AgencyLeadStage" AS ENUM ('FOUND', 'CONTACTED', 'REPLIED', 'QUALIFIED', 'OFFERED', 'WON', 'LOST', 'DO_NOT_CONTACT');

-- CreateEnum
CREATE TYPE "AgencyOfferStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED');

-- CreateEnum
CREATE TYPE "AgencySaleStatus" AS ENUM ('REVIEW', 'AWAITING_PAYMENT', 'PAID', 'CANCELED');

-- CreateTable
CREATE TABLE "AgencyAgent" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "area" "AgencyArea" NOT NULL,
    "status" "AgencyAgentStatus" NOT NULL DEFAULT 'SETUP',
    "order" INTEGER NOT NULL DEFAULT 0,
    "runsOn" TEXT,
    "routine" TEXT,
    "instructions" TEXT NOT NULL DEFAULT '',
    "params" JSONB NOT NULL DEFAULT '[]',
    "scopes" TEXT[],
    "needsApproval" BOOLEAN NOT NULL DEFAULT true,
    "dailyCapMicros" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "apiKeyHash" TEXT,
    "apiKeyPrefix" TEXT,
    "lastSeenAt" TIMESTAMP(3),
    "nextAgentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgencyAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyAgentVersion" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "spec" JSONB NOT NULL,
    "note" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agentId" TEXT NOT NULL,

    CONSTRAINT "AgencyAgentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyTask" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT,
    "status" "AgencyTaskStatus" NOT NULL DEFAULT 'TODO',
    "brief" TEXT NOT NULL DEFAULT '',
    "result" TEXT,
    "link" TEXT,
    "feedback" TEXT,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "idempotencyKey" TEXT,
    "createdBy" TEXT,
    "agentId" TEXT NOT NULL,
    "parentId" TEXT,

    CONSTRAINT "AgencyTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyRun" (
    "id" TEXT NOT NULL,
    "status" "AgencyRunStatus" NOT NULL DEFAULT 'RUNNING',
    "summary" TEXT,
    "error" TEXT,
    "costMicros" INTEGER NOT NULL DEFAULT 0,
    "agentVersion" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "agentId" TEXT NOT NULL,
    "taskId" TEXT,

    CONSTRAINT "AgencyRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyDecision" (
    "id" TEXT NOT NULL,
    "type" "AgencyDecisionType" NOT NULL,
    "status" "AgencyDecisionStatus" NOT NULL DEFAULT 'OPEN',
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "link" TEXT,
    "options" TEXT[],
    "answer" TEXT,
    "note" TEXT,
    "answeredBy" TEXT,
    "answeredAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "notifyError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idempotencyKey" TEXT,
    "agentId" TEXT NOT NULL,
    "taskId" TEXT,
    "leadId" TEXT,
    "saleId" TEXT,

    CONSTRAINT "AgencyDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyLead" (
    "id" TEXT NOT NULL,
    "stage" "AgencyLeadStage" NOT NULL DEFAULT 'FOUND',
    "company" TEXT,
    "person" TEXT,
    "phone" TEXT,
    "instagram" TEXT,
    "email" TEXT,
    "source" TEXT,
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "pain" TEXT,
    "summary" TEXT,
    "outreach" TEXT,
    "lossReason" TEXT,
    "humanOwned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "agentId" TEXT,

    CONSTRAINT "AgencyLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyLeadEvent" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leadId" TEXT NOT NULL,

    CONSTRAINT "AgencyLeadEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencyOffer" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "AgencyOfferStatus" NOT NULL DEFAULT 'DRAFT',
    "order" INTEGER NOT NULL DEFAULT 0,
    "audience" TEXT,
    "includes" TEXT,
    "excludes" TEXT,
    "deliveryTime" TEXT,
    "clientSends" TEXT,
    "cancellation" TEXT,
    "setupCents" INTEGER,
    "monthlyCents" INTEGER,
    "sellsAlone" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgencyOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencySale" (
    "id" TEXT NOT NULL,
    "status" "AgencySaleStatus" NOT NULL DEFAULT 'REVIEW',
    "offerVersion" INTEGER NOT NULL,
    "offerName" TEXT NOT NULL,
    "setupCents" INTEGER,
    "monthlyCents" INTEGER,
    "notes" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "idempotencyKey" TEXT,
    "leadId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "agentId" TEXT,
    "contactId" TEXT,

    CONSTRAINT "AgencySale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgencySettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "allPaused" BOOLEAN NOT NULL DEFAULT false,
    "ownerWhatsapp" TEXT,
    "reviewFirstSales" INTEGER NOT NULL DEFAULT 10,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgencySettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgencyAgent_slug_key" ON "AgencyAgent"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyAgent_apiKeyHash_key" ON "AgencyAgent"("apiKeyHash");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyAgentVersion_agentId_version_key" ON "AgencyAgentVersion"("agentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyTask_idempotencyKey_key" ON "AgencyTask"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgencyTask_agentId_status_createdAt_idx" ON "AgencyTask"("agentId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AgencyTask_status_updatedAt_idx" ON "AgencyTask"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "AgencyTask_parentId_idx" ON "AgencyTask"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyRun_idempotencyKey_key" ON "AgencyRun"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgencyRun_agentId_startedAt_idx" ON "AgencyRun"("agentId", "startedAt");

-- CreateIndex
CREATE INDEX "AgencyRun_taskId_idx" ON "AgencyRun"("taskId");

-- CreateIndex
CREATE INDEX "AgencyRun_startedAt_idx" ON "AgencyRun"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyDecision_idempotencyKey_key" ON "AgencyDecision"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgencyDecision_status_createdAt_idx" ON "AgencyDecision"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AgencyDecision_agentId_idx" ON "AgencyDecision"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyLead_phone_key" ON "AgencyLead"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyLead_instagram_key" ON "AgencyLead"("instagram");

-- CreateIndex
CREATE INDEX "AgencyLead_stage_updatedAt_idx" ON "AgencyLead"("stage", "updatedAt");

-- CreateIndex
CREATE INDEX "AgencyLeadEvent_leadId_createdAt_idx" ON "AgencyLeadEvent"("leadId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyOffer_slug_key" ON "AgencyOffer"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "AgencySale_idempotencyKey_key" ON "AgencySale"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgencySale_status_createdAt_idx" ON "AgencySale"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AgencySale_leadId_idx" ON "AgencySale"("leadId");

-- AddForeignKey
ALTER TABLE "AgencyAgent" ADD CONSTRAINT "AgencyAgent_nextAgentId_fkey" FOREIGN KEY ("nextAgentId") REFERENCES "AgencyAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyAgentVersion" ADD CONSTRAINT "AgencyAgentVersion_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyTask" ADD CONSTRAINT "AgencyTask_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyTask" ADD CONSTRAINT "AgencyTask_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "AgencyTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyRun" ADD CONSTRAINT "AgencyRun_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyRun" ADD CONSTRAINT "AgencyRun_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AgencyTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyDecision" ADD CONSTRAINT "AgencyDecision_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyDecision" ADD CONSTRAINT "AgencyDecision_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AgencyTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyDecision" ADD CONSTRAINT "AgencyDecision_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AgencyLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyDecision" ADD CONSTRAINT "AgencyDecision_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "AgencySale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyLead" ADD CONSTRAINT "AgencyLead_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencyLeadEvent" ADD CONSTRAINT "AgencyLeadEvent_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AgencyLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencySale" ADD CONSTRAINT "AgencySale_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AgencyLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencySale" ADD CONSTRAINT "AgencySale_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "AgencyOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencySale" ADD CONSTRAINT "AgencySale_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgencyAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgencySale" ADD CONSTRAINT "AgencySale_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
