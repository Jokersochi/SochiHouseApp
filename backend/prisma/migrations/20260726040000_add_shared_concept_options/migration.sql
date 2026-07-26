ALTER TABLE "Project" ADD COLUMN "sharedRevisionIds" TEXT NOT NULL DEFAULT '[]';

ALTER TABLE "ProjectComment" ADD COLUMN "revisionId" TEXT;
ALTER TABLE "ProjectComment" ADD COLUMN "revisionLabel" TEXT;

ALTER TABLE "ProjectDecision" ADD COLUMN "revisionId" TEXT;
ALTER TABLE "ProjectDecision" ADD COLUMN "revisionLabel" TEXT;
