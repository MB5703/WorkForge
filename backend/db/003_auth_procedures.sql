-- 003_auth_procedures.sql
-- Stored procedures used by the login API. Safe to re-run (CREATE OR ALTER).
-- Users are returned with RoleId and the role name (RoleName) from dbo.Roles.
USE HRMS;
GO

CREATE OR ALTER PROCEDURE dbo.usp_User_GetByEmail
    @Email NVARCHAR(256)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.EmployeeCode, u.FirstName, u.LastName, u.Email, u.PasswordHash,
           u.RoleId, r.Name AS RoleName, u.ManagerId, u.IsActive, u.CreatedAt, u.LastLoginAt
    FROM dbo.Users u
    JOIN dbo.Roles r ON r.RoleId = u.RoleId
    WHERE u.Email = @Email;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_User_GetById
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.EmployeeCode, u.FirstName, u.LastName, u.Email, u.PasswordHash,
           u.RoleId, r.Name AS RoleName, u.ManagerId, u.IsActive, u.CreatedAt, u.LastLoginAt
    FROM dbo.Users u
    JOIN dbo.Roles r ON r.RoleId = u.RoleId
    WHERE u.UserId = @UserId;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_User_UpdateLastLogin
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Users SET LastLoginAt = SYSUTCDATETIME() WHERE UserId = @UserId;
END
GO
