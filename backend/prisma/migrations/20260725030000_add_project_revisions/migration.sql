-- Immutable project snapshots make client-feedback decisions reversible.
CREATE TABLE "ProjectRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "label" TEXT,
    "payload" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectRevision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProjectRevision_projectId_revisionNumber_key" ON "ProjectRevision"("projectId", "revisionNumber");
CREATE INDEX "ProjectRevision_projectId_createdAt_idx" ON "ProjectRevision"("projectId", "createdAt");

-- Existing projects start with an imported baseline instead of losing their pre-history state.
INSERT INTO "ProjectRevision" ("id", "projectId", "revisionNumber", "label", "payload", "createdAt")
SELECT 'legacy_' || lower(hex(randomblob(16))), "id", 1, 'Исходная версия', "payload", "updatedAt"
FROM "Project";
