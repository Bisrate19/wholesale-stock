-- Preserve the previous ADMIN and ENCODER role permissions
-- as individual UserPermission grants.

INSERT INTO "UserPermission" ("userId", "permission", "grantedAt", "grantedById")
SELECT
    u."id",
    mapping."permission"::"PermissionCode",
    CURRENT_TIMESTAMP,
    NULL
FROM "User" u
JOIN (
    VALUES
        ('ADMIN', 'DASHBOARD_VIEW'),
        ('ADMIN', 'STOCK_VIEW'),
        ('ADMIN', 'STOCK_RECEIVE'),
        ('ADMIN', 'STOCK_DISPATCH'),
        ('ADMIN', 'STOCK_ADJUSTMENT_REQUEST'),
        ('ADMIN', 'PRODUCTS_VIEW'),
        ('ADMIN', 'PRODUCTS_MANAGE'),
        ('ADMIN', 'CATEGORIES_MANAGE'),
        ('ADMIN', 'WINE_PRICE'),
        ('ADMIN', 'WINE_VIEW'),
        ('ADMIN', 'WINE_LOAD'),
        ('ADMIN', 'WINE_RETURN'),
        ('ADMIN', 'WINE_CLOSE'),
        ('ADMIN', 'REPORTS_VIEW'),
        ('ENCODER', 'DASHBOARD_VIEW'),
        ('ENCODER', 'STOCK_VIEW'),
        ('ENCODER', 'STOCK_RECEIVE'),
        ('ENCODER', 'STOCK_DISPATCH'),
        ('ENCODER', 'STOCK_ADJUSTMENT_REQUEST'),
        ('ENCODER', 'PRODUCTS_VIEW'),
        ('ENCODER', 'WINE_VIEW'),
        ('ENCODER', 'WINE_CLOSE')
) AS mapping("role", "permission")
    ON u."role"::text = mapping."role"
WHERE u."role"::text IN ('ADMIN', 'ENCODER')
ON CONFLICT ("userId", "permission") DO NOTHING;