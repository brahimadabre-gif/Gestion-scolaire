-- Comptes développeur temporaires (20/12/2026) — à exécuter UNE fois dans Neon (SQL Editor).
CREATE TABLE IF NOT EXISTS "GsppDevTemporaire" (
  "id"           TEXT NOT NULL,
  "username"     TEXT NOT NULL,
  "passwordHash" JSONB NOT NULL,
  "expireLe"     TIMESTAMP(3) NOT NULL,
  "appareil"     TEXT,
  "utiliseLe"    TIMESTAMP(3),
  "revoqueLe"    TIMESTAMP(3),
  "note"         TEXT,
  "creePar"      TEXT NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GsppDevTemporaire_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "GsppDevTemporaire_username_key" ON "GsppDevTemporaire"("username");
CREATE INDEX IF NOT EXISTS "GsppDevTemporaire_expireLe_idx" ON "GsppDevTemporaire"("expireLe");
