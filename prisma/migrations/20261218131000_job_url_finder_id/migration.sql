-- Record the signed-in job finder on each gathered job.
-- The old addedById column pointed at the unused User table, so account logins left it empty.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_job_urls" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "added_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "platform" TEXT NOT NULL,
    "company_application_link" TEXT NOT NULL,
    "company" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL DEFAULT '',
    "job_platform_link" TEXT NOT NULL,
    "stack" TEXT NOT NULL DEFAULT '',
    "remote" TEXT NOT NULL DEFAULT '',
    "clearance_status" TEXT NOT NULL DEFAULT '',
    "job_posted_date" DATETIME,
    "finder_id" TEXT NOT NULL DEFAULT ''
);
INSERT INTO "new_job_urls" (
    "id",
    "added_date",
    "platform",
    "company_application_link",
    "company",
    "role",
    "job_platform_link",
    "stack",
    "remote",
    "clearance_status",
    "job_posted_date",
    "finder_id"
)
SELECT
    "id",
    "added_date",
    "platform",
    "company_application_link",
    "company",
    "role",
    "job_platform_link",
    "stack",
    "remote",
    "clearance_status",
    "job_posted_date",
    COALESCE("addedById", '')
FROM "job_urls";
DROP TABLE "job_urls";
ALTER TABLE "new_job_urls" RENAME TO "job_urls";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
