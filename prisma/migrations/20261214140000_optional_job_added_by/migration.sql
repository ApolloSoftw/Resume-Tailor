-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_job_urls" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "added_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "platform" TEXT NOT NULL,
    "original_job_link" TEXT NOT NULL,
    "company" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL DEFAULT '',
    "job_platform_link" TEXT NOT NULL,
    "stack" TEXT NOT NULL DEFAULT '',
    "remote" TEXT NOT NULL DEFAULT '',
    "clearance_status" TEXT NOT NULL DEFAULT '',
    "job_posted_date" DATETIME,
    "addedById" TEXT,
    CONSTRAINT "job_urls_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_job_urls" ("addedById", "added_date", "clearance_status", "company", "id", "job_platform_link", "job_posted_date", "original_job_link", "platform", "remote", "role", "stack") SELECT "addedById", "added_date", "clearance_status", "company", "id", "job_platform_link", "job_posted_date", "original_job_link", "platform", "remote", "role", "stack" FROM "job_urls";
DROP TABLE "job_urls";
ALTER TABLE "new_job_urls" RENAME TO "job_urls";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
