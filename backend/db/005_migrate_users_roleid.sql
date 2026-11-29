-- 005_migrate_users_roleid.sql
-- One-time migration for databases created before the Roles table existed:
-- replaces the text column Users.Role with Users.RoleId -> Roles.RoleId.
-- Run 002_users.sql first (it creates and seeds dbo.Roles). Safe to re-run; no-op on a fresh database.
USE HRMS;
GO

IF COL_LENGTH(N'dbo.Users', N'RoleId') IS NULL
    ALTER TABLE dbo.Users ADD RoleId INT NULL;
GO

IF COL_LENGTH(N'dbo.Users', N'Role') IS NOT NULL
BEGIN
    -- Dynamic SQL: the Role column does not exist on fresh databases, so it can't be referenced directly.
    EXEC (N'UPDATE u SET RoleId = r.RoleId
            FROM dbo.Users u JOIN dbo.Roles r ON r.Name = u.Role
            WHERE u.RoleId IS NULL;');

    IF EXISTS (SELECT 1 FROM dbo.Users WHERE RoleId IS NULL)
        THROW 50001, N'Some users have a Role that does not match dbo.Roles; fix them before migrating.', 1;

    ALTER TABLE dbo.Users DROP CONSTRAINT IF EXISTS CK_Users_Role;
    ALTER TABLE dbo.Users DROP COLUMN Role;
END
GO

IF EXISTS (SELECT 1 FROM sys.columns
           WHERE object_id = OBJECT_ID(N'dbo.Users') AND name = N'RoleId' AND is_nullable = 1)
    ALTER TABLE dbo.Users ALTER COLUMN RoleId INT NOT NULL;
GO

IF OBJECT_ID(N'dbo.FK_Users_Roles', N'F') IS NULL
    ALTER TABLE dbo.Users ADD CONSTRAINT FK_Users_Roles FOREIGN KEY (RoleId) REFERENCES dbo.Roles(RoleId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Users') AND name = N'IX_Users_RoleId')
    CREATE INDEX IX_Users_RoleId ON dbo.Users(RoleId);
GO
