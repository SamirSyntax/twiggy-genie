-- schema.prisma already has User.name, but no migration created the column.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT 'Food Genie User';
