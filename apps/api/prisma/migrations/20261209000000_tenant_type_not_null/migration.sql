-- 20261120200000_restore_tenant_type_logourl recriou "type" sem NOT NULL nem default:
-- tenants daquela janela ficaram com NULL e somem do cadastro de guia (que filtra por tipo).
-- Alinha o banco ao schema.prisma: vazio vira AGENCIA, padrão AGENCIA, obrigatório.
UPDATE "Tenant" SET "type" = 'AGENCIA' WHERE "type" IS NULL;
ALTER TABLE "Tenant" ALTER COLUMN "type" SET DEFAULT 'AGENCIA';
ALTER TABLE "Tenant" ALTER COLUMN "type" SET NOT NULL;
