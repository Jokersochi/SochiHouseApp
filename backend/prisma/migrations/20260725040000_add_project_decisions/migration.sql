-- Client decisions are separate from free-form comments so the owner can measure agreement.
CREATE TABLE "ProjectDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "authorName" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectDecision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProjectDecision_projectId_createdAt_idx" ON "ProjectDecision"("projectId", "createdAt");
