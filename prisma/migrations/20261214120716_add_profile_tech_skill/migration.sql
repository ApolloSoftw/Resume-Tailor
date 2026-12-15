-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL,
    "age" INTEGER,
    "address" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "work_history" JSONB NOT NULL DEFAULT [],
    "education" JSONB NOT NULL DEFAULT [],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "deleted_status" BOOLEAN NOT NULL DEFAULT false,
    "tech_skill_id" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "profiles_tech_skill_id_fkey" FOREIGN KEY ("tech_skill_id") REFERENCES "tech_skills" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_profiles" ("address", "age", "city", "createdAt", "deleted_status", "education", "email", "enabled", "id", "name", "password", "phone", "state", "updatedAt", "work_history") SELECT "address", "age", "city", "createdAt", "deleted_status", "education", "email", "enabled", "id", "name", "password", "phone", "state", "updatedAt", "work_history" FROM "profiles";
DROP TABLE "profiles";
ALTER TABLE "new_profiles" RENAME TO "profiles";
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
