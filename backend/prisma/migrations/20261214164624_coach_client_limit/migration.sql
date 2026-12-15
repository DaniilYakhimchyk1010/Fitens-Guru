-- AlterTable
ALTER TABLE "coach_profiles" ADD COLUMN     "client_limit" SMALLINT NOT NULL DEFAULT 10;

-- Prisma не описывает CHECK: лимит от 1 до 200 клиентов.
ALTER TABLE "coach_profiles"
  ADD CONSTRAINT "chk_coach_profiles_client_limit" CHECK ("client_limit" BETWEEN 1 AND 200);
