-- 006_leave_tables.sql
-- Leave management tables: LeaveTypes (fixed IDs), LeaveBalances (yearly quota per user/type),
-- LeaveRequests and Notifications. Safe to re-run.
-- LeaveRequests.Status: 1 Pending, 2 Approved, 3 Rejected, 4 Cancelled.
USE HRMS;
GO

IF OBJECT_ID(N'dbo.LeaveTypes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LeaveTypes
    (
        LeaveTypeId INT           NOT NULL CONSTRAINT PK_LeaveTypes PRIMARY KEY,
        Name        NVARCHAR(50)  NOT NULL CONSTRAINT UQ_LeaveTypes_Name UNIQUE,
        DefaultDays DECIMAL(5,1)  NOT NULL
    );
END
GO

-- Fixed IDs, mirrored by the C# LeaveTypeId enum and the TS enum. Defaults are only
-- inserted for new rows so an admin's edits to DefaultDays are not overwritten.
MERGE dbo.LeaveTypes AS t
USING (VALUES (1, N'Privileged', 18.0), (2, N'Sick', 12.0), (3, N'Casual', 12.0)) AS s (LeaveTypeId, Name, DefaultDays)
ON t.LeaveTypeId = s.LeaveTypeId
WHEN MATCHED THEN UPDATE SET Name = s.Name
WHEN NOT MATCHED THEN INSERT (LeaveTypeId, Name, DefaultDays) VALUES (s.LeaveTypeId, s.Name, s.DefaultDays);
GO

IF OBJECT_ID(N'dbo.LeaveBalances', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LeaveBalances
    (
        UserId        INT          NOT NULL,
        LeaveTypeId   INT          NOT NULL,
        [Year]        INT          NOT NULL,
        AllocatedDays DECIMAL(5,1) NOT NULL CONSTRAINT CK_LeaveBalances_Allocated CHECK (AllocatedDays >= 0),
        CONSTRAINT PK_LeaveBalances PRIMARY KEY (UserId, LeaveTypeId, [Year]),
        CONSTRAINT FK_LeaveBalances_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_LeaveBalances_LeaveTypes FOREIGN KEY (LeaveTypeId) REFERENCES dbo.LeaveTypes (LeaveTypeId)
    );
END
GO

IF OBJECT_ID(N'dbo.LeaveRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LeaveRequests
    (
        RequestId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LeaveRequests PRIMARY KEY,
        UserId        INT           NOT NULL,
        LeaveTypeId   INT           NOT NULL,
        StartDate     DATE          NOT NULL,
        EndDate       DATE          NOT NULL,
        IsHalfDay     BIT           NOT NULL CONSTRAINT DF_LeaveRequests_IsHalfDay DEFAULT 0,
        Days          DECIMAL(4,1)  NOT NULL CONSTRAINT CK_LeaveRequests_Days CHECK (Days > 0),
        Reason        NVARCHAR(500) NOT NULL,
        Status        TINYINT       NOT NULL CONSTRAINT DF_LeaveRequests_Status DEFAULT 1
                                    CONSTRAINT CK_LeaveRequests_Status CHECK (Status BETWEEN 1 AND 4),
        ReviewerId    INT           NULL,
        ReviewedAt    DATETIME2(0)  NULL,
        ReviewComment NVARCHAR(500) NULL,
        CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_LeaveRequests_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_LeaveRequests_Dates CHECK (EndDate >= StartDate),
        CONSTRAINT FK_LeaveRequests_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_LeaveRequests_Reviewer FOREIGN KEY (ReviewerId) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_LeaveRequests_LeaveTypes FOREIGN KEY (LeaveTypeId) REFERENCES dbo.LeaveTypes (LeaveTypeId)
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LeaveRequests_User' AND object_id = OBJECT_ID(N'dbo.LeaveRequests'))
    CREATE INDEX IX_LeaveRequests_User ON dbo.LeaveRequests (UserId, StartDate);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LeaveRequests_Status' AND object_id = OBJECT_ID(N'dbo.LeaveRequests'))
    CREATE INDEX IX_LeaveRequests_Status ON dbo.LeaveRequests (Status, CreatedAt);
GO

IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications
    (
        NotificationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notifications PRIMARY KEY,
        UserId         INT           NOT NULL,
        [Type]         NVARCHAR(40)  NOT NULL,
        Title          NVARCHAR(120) NOT NULL,
        [Message]      NVARCHAR(500) NOT NULL,
        LeaveRequestId INT           NULL,
        IsRead         BIT           NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT 0,
        CreatedAt      DATETIME2(0)  NOT NULL CONSTRAINT DF_Notifications_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
        CONSTRAINT FK_Notifications_LeaveRequests FOREIGN KEY (LeaveRequestId) REFERENCES dbo.LeaveRequests (RequestId)
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Notifications_User' AND object_id = OBJECT_ID(N'dbo.Notifications'))
    CREATE INDEX IX_Notifications_User ON dbo.Notifications (UserId, IsRead, CreatedAt DESC);
GO
