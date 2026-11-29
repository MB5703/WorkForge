-- 002_users.sql
-- Roles lookup + Users table (login identity, name, role and reporting line). Idempotent.
-- Existing databases created before the Roles table: run this, then 005_migrate_users_roleid.sql.
USE HRMS;
GO

-- ---------- Roles ----------
-- RoleId values are fixed (no IDENTITY) because the code refers to them:
-- C# Hrms.Api.Models.RoleIds / TS RoleId in auth.models.ts. Keep them in sync.
IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles
    (
        RoleId      INT           NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
        Name        NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Roles_Name UNIQUE,
        Description NVARCHAR(200) NULL,
        IsActive    BIT           NOT NULL CONSTRAINT DF_Roles_IsActive DEFAULT (1),
        CreatedAt   DATETIME2(0)  NOT NULL CONSTRAINT DF_Roles_CreatedAt DEFAULT (SYSUTCDATETIME())
    );
END
GO

MERGE dbo.Roles AS t
USING (VALUES
    (1, N'Admin',    N'Full access: manages users, settings and all HR data'),
    (2, N'Manager',  N'Reporting manager: views and approves requests for their team'),
    (3, N'Employee', N'Regular employee: self-service access')
) AS s (RoleId, Name, Description)
ON t.RoleId = s.RoleId
WHEN MATCHED AND (t.Name <> s.Name OR ISNULL(t.Description, N'') <> s.Description) THEN
    UPDATE SET Name = s.Name, Description = s.Description
WHEN NOT MATCHED BY TARGET THEN
    INSERT (RoleId, Name, Description) VALUES (s.RoleId, s.Name, s.Description);
GO

-- ---------- Users ----------
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users
    (
        UserId        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        EmployeeCode  NVARCHAR(20)  NOT NULL CONSTRAINT UQ_Users_EmployeeCode UNIQUE,
        FirstName     NVARCHAR(100) NOT NULL,
        LastName      NVARCHAR(100) NOT NULL,
        Email         NVARCHAR(256) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
        PasswordHash  NVARCHAR(200) NOT NULL,
        RoleId        INT NOT NULL
            CONSTRAINT FK_Users_Roles REFERENCES dbo.Roles(RoleId),
        ManagerId     INT NULL
            CONSTRAINT FK_Users_Manager REFERENCES dbo.Users(UserId),
        IsActive      BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
        CreatedAt     DATETIME2(0) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
        LastLoginAt   DATETIME2(0) NULL
    );

    CREATE INDEX IX_Users_ManagerId ON dbo.Users(ManagerId);
    CREATE INDEX IX_Users_RoleId ON dbo.Users(RoleId);
END
GO
