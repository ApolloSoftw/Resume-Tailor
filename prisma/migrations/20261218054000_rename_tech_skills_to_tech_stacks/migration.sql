ALTER TABLE "tech_skills" RENAME TO "tech_stacks";
ALTER TABLE "profile_tech_skills" RENAME TO "profile_tech_stacks";
ALTER TABLE "profile_tech_stacks" RENAME COLUMN "tech_skill_id" TO "tech_stack_id";

DROP INDEX "tech_skills_name_key";
CREATE UNIQUE INDEX "tech_stacks_name_key" ON "tech_stacks"("name");

DROP INDEX "profile_tech_skills_tech_skill_id_idx";
CREATE INDEX "profile_tech_stacks_tech_stack_id_idx" ON "profile_tech_stacks"("tech_stack_id");
