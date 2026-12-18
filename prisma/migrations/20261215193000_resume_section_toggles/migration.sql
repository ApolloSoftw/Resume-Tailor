-- AlterTable
ALTER TABLE "profiles" ADD COLUMN "include_summary" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "profiles" ADD COLUMN "tech_skill_prompt" TEXT NOT NULL DEFAULT '';
ALTER TABLE "profiles" ADD COLUMN "include_tech_skills" BOOLEAN NOT NULL DEFAULT true;
