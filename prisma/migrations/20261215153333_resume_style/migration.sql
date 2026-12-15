-- CreateTable
CREATE TABLE "resume_style" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "preview_pdf" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_job_profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "job_id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "already" BOOLEAN NOT NULL DEFAULT false,
    "bid_status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT NOT NULL DEFAULT '',
    "bid_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resume_link" TEXT NOT NULL DEFAULT '',
    "resume_style_id" TEXT,
    "cost" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "job_profile_resume_style_id_fkey" FOREIGN KEY ("resume_style_id") REFERENCES "resume_style" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "job_profile_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_urls" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "job_profile_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_job_profile" ("already", "bid_date", "bid_status", "cost", "id", "job_id", "profile_id", "reason", "resume_link", "resume_style_id") SELECT "already", "bid_date", "bid_status", "cost", "id", "job_id", "profile_id", "reason", "resume_link", "resume_style_id" FROM "job_profile";
DROP TABLE "job_profile";
ALTER TABLE "new_job_profile" RENAME TO "job_profile";
CREATE UNIQUE INDEX "job_profile_job_id_profile_id_key" ON "job_profile"("job_id", "profile_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "resume_style_name_key" ON "resume_style"("name");
