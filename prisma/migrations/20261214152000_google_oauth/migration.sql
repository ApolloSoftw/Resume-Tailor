-- CreateTable
CREATE TABLE "google_app_config" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "client_id" TEXT NOT NULL DEFAULT '',
    "client_secret_encrypted" TEXT NOT NULL DEFAULT '',
    "picker_api_key" TEXT NOT NULL DEFAULT '',
    "app_id" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "google_connections" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "refresh_token_encrypted" TEXT NOT NULL,
    "folder_id" TEXT NOT NULL DEFAULT '',
    "folder_name" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "job_sheet_syncs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "job_url_id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "sheet_name" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "error" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "job_sheet_syncs_job_url_id_fkey" FOREIGN KEY ("job_url_id") REFERENCES "job_urls" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_accounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "permission" JSONB NOT NULL DEFAULT '[]',
    "google_connection_id" TEXT,
    "drive_folder_id" TEXT NOT NULL DEFAULT '',
    "drive_folder_name" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "accounts_google_connection_id_fkey" FOREIGN KEY ("google_connection_id") REFERENCES "google_connections" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_accounts" ("createdAt", "email", "id", "password", "permission", "updatedAt") SELECT "createdAt", "email", "id", "password", "permission", "updatedAt" FROM "accounts";
DROP TABLE "accounts";
ALTER TABLE "new_accounts" RENAME TO "accounts";
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "google_connections_email_key" ON "google_connections"("email");

-- CreateIndex
CREATE UNIQUE INDEX "job_sheet_syncs_job_url_id_profile_id_key" ON "job_sheet_syncs"("job_url_id", "profile_id");
