-- 004_seed_users.sql
-- Dev/test users. Idempotent (inserts only missing emails).
-- All users share the dev password: Password@123 (stored as a BCrypt hash, cost 11).
-- RoleId: 1 = Admin, 2 = Manager, 3 = Employee (see dbo.Roles in 002_users.sql).
USE HRMS;
GO

DECLARE @Hash NVARCHAR(200) = N'$2a$11$hQvL5cFWzJxj8/dlxs6R.uBF2Z6q.CB0RX1Dm49uDQKBgkFYtCM2K';

-- Admin
IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Email = N'malay.bhuyia@workforge.local')
    INSERT INTO dbo.Users (EmployeeCode, FirstName, LastName, Email, PasswordHash, RoleId)
    VALUES (N'WF001', N'Malay', N'Bhuyia', N'malay.bhuyia@workforge.local', @Hash, 1);

-- Reporting manager (reports to the admin)
IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Email = N'priya.sharma@workforge.local')
    INSERT INTO dbo.Users (EmployeeCode, FirstName, LastName, Email, PasswordHash, RoleId, ManagerId)
    VALUES (N'WF002', N'Priya', N'Sharma', N'priya.sharma@workforge.local', @Hash, 2,
            (SELECT UserId FROM dbo.Users WHERE EmployeeCode = N'WF001'));

-- Employees (report to the manager)
DECLARE @ManagerId INT = (SELECT UserId FROM dbo.Users WHERE EmployeeCode = N'WF002');

INSERT INTO dbo.Users (EmployeeCode, FirstName, LastName, Email, PasswordHash, RoleId, ManagerId)
SELECT s.EmployeeCode, s.FirstName, s.LastName, s.Email, @Hash, 3, @ManagerId
FROM (VALUES
    (N'WF003', N'Rahul',  N'Verma', N'rahul.verma@workforge.local'),
    (N'WF004', N'Ananya', N'Das',   N'ananya.das@workforge.local'),
    (N'WF005', N'Arjun',  N'Nair',  N'arjun.nair@workforge.local'),
    (N'WF006', N'Sneha',  N'Patel', N'sneha.patel@workforge.local'),
    (N'WF007', N'Vikram', N'Singh', N'vikram.singh@workforge.local')
) AS s (EmployeeCode, FirstName, LastName, Email)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Users u WHERE u.Email = s.Email);
GO
