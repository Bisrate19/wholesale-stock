-- Consolidate existing ADMIN operational wine permissions.
-- Require all four legacy permissions before granting WINE_MANAGE.
-- Preserve all legacy grants and all existing price permissions.

INSERT INTO "UserPermission" (
    "userId",
    "permission",
    "grantedAt",
    "grantedById"
)
SELECT
    u."id",
    'WINE_MANAGE'::"PermissionCode",
    CURRENT_TIMESTAMP,
    NULL
FROM "User" u
WHERE u."role"::text = 'ADMIN'
  AND EXISTS (
      SELECT 1
      FROM "UserPermission" p
      WHERE p."userId" = u."id"
        AND p."permission"::text = 'WINE_VIEW'
  )
  AND EXISTS (
      SELECT 1
      FROM "UserPermission" p
      WHERE p."userId" = u."id"
        AND p."permission"::text = 'WINE_LOAD'
  )
  AND EXISTS (
      SELECT 1
      FROM "UserPermission" p
      WHERE p."userId" = u."id"
        AND p."permission"::text = 'WINE_RETURN'
  )
  AND EXISTS (
      SELECT 1
      FROM "UserPermission" p
      WHERE p."userId" = u."id"
        AND p."permission"::text = 'WINE_CLOSE'
  )
ON CONFLICT ("userId", "permission") DO NOTHING;
