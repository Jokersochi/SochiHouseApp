-- Unread client feedback stays visible to the project owner until it is opened.
ALTER TABLE "ProjectComment" ADD COLUMN "readAt" DATETIME;
ALTER TABLE "ProjectDecision" ADD COLUMN "readAt" DATETIME;

CREATE INDEX "ProjectComment_projectId_readAt_idx" ON "ProjectComment"("projectId", "readAt");
CREATE INDEX "ProjectDecision_projectId_readAt_idx" ON "ProjectDecision"("projectId", "readAt");
