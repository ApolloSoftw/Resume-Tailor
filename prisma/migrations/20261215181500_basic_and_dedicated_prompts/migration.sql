-- AlterTable
ALTER TABLE "tech_skills" ADD COLUMN "basic_prompt" TEXT NOT NULL DEFAULT '';
ALTER TABLE "profiles" ADD COLUMN "summary_prompt" TEXT NOT NULL DEFAULT '';
