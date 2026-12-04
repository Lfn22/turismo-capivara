-- Data migration (G3-01): o tenant de sistema dos guias autônomos foi criado com o padrão PENDING,
-- e a reserva exige tenant APPROVED. Sem efeito se já estiver aprovado ou se não existir.
UPDATE "Tenant"
SET "approvalStatus" = 'APPROVED'
WHERE "slug" = 'independente'
  AND "approvalStatus" <> 'APPROVED';
