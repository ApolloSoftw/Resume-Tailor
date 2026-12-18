CREATE TABLE "profile_tech_skills" (
    "profile_id" TEXT NOT NULL,
    "tech_skill_id" TEXT NOT NULL,
    CONSTRAINT "profile_tech_skills_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "profile_tech_skills_tech_skill_id_fkey" FOREIGN KEY ("tech_skill_id") REFERENCES "tech_skills" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("profile_id", "tech_skill_id")
);

INSERT INTO "profile_tech_skills" ("profile_id", "tech_skill_id")
SELECT "id", "tech_skill_id"
FROM "profiles"
WHERE "tech_skill_id" IS NOT NULL AND "tech_skill_id" != '';

CREATE INDEX "profile_tech_skills_tech_skill_id_idx" ON "profile_tech_skills"("tech_skill_id");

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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "linkedin_url" TEXT NOT NULL DEFAULT '',
    "summary_prompt" TEXT NOT NULL DEFAULT '',
    "include_summary" BOOLEAN NOT NULL DEFAULT true,
    "tech_skill_prompt" TEXT NOT NULL DEFAULT '',
    "include_tech_skills" BOOLEAN NOT NULL DEFAULT true,
    "resume_style_id" TEXT
);
INSERT INTO "new_profiles" (
    "id", "name", "email", "password", "phone", "age", "address", "city", "state",
    "work_history", "education", "enabled", "deleted_status", "createdAt", "updatedAt",
    "linkedin_url", "summary_prompt", "include_summary", "tech_skill_prompt",
    "include_tech_skills", "resume_style_id"
)
SELECT
    "id", "name", "email", "password", "phone", "age", "address", "city", "state",
    "work_history", "education", "enabled", "deleted_status", "createdAt", "updatedAt",
    "linkedin_url", "summary_prompt", "include_summary", "tech_skill_prompt",
    "include_tech_skills", "resume_style_id"
FROM "profiles";
DROP TABLE "profiles";
ALTER TABLE "new_profiles" RENAME TO "profiles";
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");
PRAGMA foreign_keys=ON;
