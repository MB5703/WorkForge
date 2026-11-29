-- 007_leave_procedures.sql
-- Stored procedures for leave management and notifications. Safe to re-run (CREATE OR ALTER).
-- Business-rule failures are raised with THROW and mapped by the API (LeaveException):
--   50001 not found | 50002 not allowed | 50003 conflict (overlap / not pending) | 50004 invalid (balance etc.)
-- A missing LeaveBalances row means "use LeaveTypes.DefaultDays" everywhere.
USE HRMS;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetTypes
AS
BEGIN
    SET NOCOUNT ON;
    SELECT LeaveTypeId, Name, DefaultDays FROM dbo.LeaveTypes ORDER BY LeaveTypeId;
END
GO

-- One leave request with employee / reviewer details.
CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetById
    @RequestId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT lr.RequestId, lr.UserId, u.EmployeeCode, u.FirstName + N' ' + u.LastName AS EmployeeName,
           lr.LeaveTypeId, lt.Name AS LeaveTypeName, lr.StartDate, lr.EndDate, lr.IsHalfDay, lr.Days,
           lr.Reason, lr.Status, lr.ReviewerId, rv.FirstName + N' ' + rv.LastName AS ReviewerName,
           lr.ReviewedAt, lr.ReviewComment, lr.CreatedAt
    FROM dbo.LeaveRequests lr
    JOIN dbo.Users u ON u.UserId = lr.UserId
    JOIN dbo.LeaveTypes lt ON lt.LeaveTypeId = lr.LeaveTypeId
    LEFT JOIN dbo.Users rv ON rv.UserId = lr.ReviewerId
    WHERE lr.RequestId = @RequestId;
END
GO

-- Allocated / approved / pending days per leave type for one user and year.
CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetBalances
    @UserId INT,
    @Year   INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT lt.LeaveTypeId, lt.Name AS LeaveTypeName,
           COALESCE(b.AllocatedDays, lt.DefaultDays) AS AllocatedDays,
           COALESCE(SUM(CASE WHEN lr.Status = 2 THEN lr.Days END), 0) AS UsedDays,
           COALESCE(SUM(CASE WHEN lr.Status = 1 THEN lr.Days END), 0) AS PendingDays
    FROM dbo.LeaveTypes lt
    LEFT JOIN dbo.LeaveBalances b
           ON b.LeaveTypeId = lt.LeaveTypeId AND b.UserId = @UserId AND b.[Year] = @Year
    LEFT JOIN dbo.LeaveRequests lr
           ON lr.LeaveTypeId = lt.LeaveTypeId AND lr.UserId = @UserId AND YEAR(lr.StartDate) = @Year
    GROUP BY lt.LeaveTypeId, lt.Name, b.AllocatedDays, lt.DefaultDays
    ORDER BY lt.LeaveTypeId;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leave_Apply
    @UserId      INT,
    @LeaveTypeId INT,
    @StartDate   DATE,
    @EndDate     DATE,
    @IsHalfDay   BIT,
    @Days        DECIMAL(4,1),
    @Reason      NVARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ManagerId INT, @RoleId INT, @Name NVARCHAR(201), @Year INT = YEAR(@StartDate);

    SELECT @ManagerId = ManagerId, @RoleId = RoleId, @Name = FirstName + N' ' + LastName
    FROM dbo.Users WHERE UserId = @UserId AND IsActive = 1;
    IF @RoleId IS NULL THROW 50001, N'User not found.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.LeaveTypes WHERE LeaveTypeId = @LeaveTypeId)
        THROW 50001, N'Leave type not found.', 1;
    IF YEAR(@EndDate) <> @Year THROW 50004, N'A leave request must fall within one calendar year.', 1;

    DECLARE @RequestId INT, @Allocated DECIMAL(5,1), @Used DECIMAL(6,1);

    BEGIN TRAN;

    -- Serialize concurrent applications by the same user.
    IF EXISTS (SELECT 1 FROM dbo.LeaveRequests WITH (UPDLOCK, HOLDLOCK)
               WHERE UserId = @UserId AND Status IN (1, 2) AND StartDate <= @EndDate AND EndDate >= @StartDate)
    BEGIN
        ROLLBACK;
        THROW 50003, N'These dates overlap an existing pending or approved leave request.', 1;
    END

    SELECT @Allocated = COALESCE(b.AllocatedDays, lt.DefaultDays)
    FROM dbo.LeaveTypes lt
    LEFT JOIN dbo.LeaveBalances b
           ON b.LeaveTypeId = lt.LeaveTypeId AND b.UserId = @UserId AND b.[Year] = @Year
    WHERE lt.LeaveTypeId = @LeaveTypeId;

    SELECT @Used = COALESCE(SUM(Days), 0)
    FROM dbo.LeaveRequests
    WHERE UserId = @UserId AND LeaveTypeId = @LeaveTypeId AND Status IN (1, 2) AND YEAR(StartDate) = @Year;

    IF @Used + @Days > @Allocated
    BEGIN
        ROLLBACK;
        DECLARE @Msg NVARCHAR(200) = N'Insufficient balance: ' + CONVERT(NVARCHAR(10), @Allocated - @Used)
                                   + N' day(s) remaining for this leave type.';
        THROW 50004, @Msg, 1;
    END

    -- An admin has no reporting manager, so their own requests are approved automatically.
    DECLARE @AutoApprove BIT = CASE WHEN @RoleId = 1 AND @ManagerId IS NULL THEN 1 ELSE 0 END;

    INSERT dbo.LeaveRequests (UserId, LeaveTypeId, StartDate, EndDate, IsHalfDay, Days, Reason, Status, ReviewerId, ReviewedAt)
    VALUES (@UserId, @LeaveTypeId, @StartDate, @EndDate, @IsHalfDay, @Days, @Reason,
            CASE WHEN @AutoApprove = 1 THEN 2 ELSE 1 END,
            CASE WHEN @AutoApprove = 1 THEN @UserId END,
            CASE WHEN @AutoApprove = 1 THEN SYSUTCDATETIME() END);
    SET @RequestId = SCOPE_IDENTITY();

    IF @AutoApprove = 0
    BEGIN
        DECLARE @TypeName NVARCHAR(50) = (SELECT Name FROM dbo.LeaveTypes WHERE LeaveTypeId = @LeaveTypeId);
        DECLARE @Text NVARCHAR(500) = @Name + N' applied for ' + @TypeName + N' leave ('
            + CONVERT(NVARCHAR(11), @StartDate, 106)
            + CASE WHEN @EndDate <> @StartDate THEN N' - ' + CONVERT(NVARCHAR(11), @EndDate, 106) ELSE N'' END
            + N', ' + CONVERT(NVARCHAR(10), @Days) + N' day(s)).';

        -- Notify the reporting manager, or every admin when the employee has none.
        INSERT dbo.Notifications (UserId, [Type], Title, [Message], LeaveRequestId)
        SELECT u.UserId, N'LeaveApplied', N'New leave request', @Text, @RequestId
        FROM dbo.Users u
        WHERE u.IsActive = 1 AND u.UserId <> @UserId
          AND ((@ManagerId IS NOT NULL AND u.UserId = @ManagerId) OR (@ManagerId IS NULL AND u.RoleId = 1));
    END

    COMMIT;

    EXEC dbo.usp_Leave_GetById @RequestId;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetMine
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT lr.RequestId, lr.UserId, u.EmployeeCode, u.FirstName + N' ' + u.LastName AS EmployeeName,
           lr.LeaveTypeId, lt.Name AS LeaveTypeName, lr.StartDate, lr.EndDate, lr.IsHalfDay, lr.Days,
           lr.Reason, lr.Status, lr.ReviewerId, rv.FirstName + N' ' + rv.LastName AS ReviewerName,
           lr.ReviewedAt, lr.ReviewComment, lr.CreatedAt
    FROM dbo.LeaveRequests lr
    JOIN dbo.Users u ON u.UserId = lr.UserId
    JOIN dbo.LeaveTypes lt ON lt.LeaveTypeId = lr.LeaveTypeId
    LEFT JOIN dbo.Users rv ON rv.UserId = lr.ReviewerId
    WHERE lr.UserId = @UserId
    ORDER BY lr.CreatedAt DESC, lr.RequestId DESC;
END
GO

-- Requests a manager (direct reports) or admin (everyone) may review. @Status NULL = all (history).
CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetForApprover
    @ApproverId INT,
    @IsAdmin    BIT,
    @Status     TINYINT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT lr.RequestId, lr.UserId, u.EmployeeCode, u.FirstName + N' ' + u.LastName AS EmployeeName,
           lr.LeaveTypeId, lt.Name AS LeaveTypeName, lr.StartDate, lr.EndDate, lr.IsHalfDay, lr.Days,
           lr.Reason, lr.Status, lr.ReviewerId, rv.FirstName + N' ' + rv.LastName AS ReviewerName,
           lr.ReviewedAt, lr.ReviewComment, lr.CreatedAt
    FROM dbo.LeaveRequests lr
    JOIN dbo.Users u ON u.UserId = lr.UserId
    JOIN dbo.LeaveTypes lt ON lt.LeaveTypeId = lr.LeaveTypeId
    LEFT JOIN dbo.Users rv ON rv.UserId = lr.ReviewerId
    WHERE (@IsAdmin = 1 OR u.ManagerId = @ApproverId)
      AND (@Status IS NULL OR lr.Status = @Status)
    ORDER BY CASE WHEN lr.Status = 1 THEN 0 ELSE 1 END, lr.CreatedAt DESC, lr.RequestId DESC;
END
GO

-- Approve (@Approve = 1) or reject a pending request. Allowed for the requester's manager or an admin.
CREATE OR ALTER PROCEDURE dbo.usp_Leave_Decide
    @RequestId  INT,
    @ReviewerId INT,
    @IsAdmin    BIT,
    @Approve    BIT,
    @Comment    NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @OwnerId INT, @Status TINYINT, @OwnerManagerId INT, @TypeName NVARCHAR(50),
            @Start DATE, @End DATE, @Days DECIMAL(4,1), @ReviewerName NVARCHAR(201);

    BEGIN TRAN;

    SELECT @OwnerId = lr.UserId, @Status = lr.Status, @OwnerManagerId = u.ManagerId, @TypeName = lt.Name,
           @Start = lr.StartDate, @End = lr.EndDate, @Days = lr.Days
    FROM dbo.LeaveRequests lr WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.Users u ON u.UserId = lr.UserId
    JOIN dbo.LeaveTypes lt ON lt.LeaveTypeId = lr.LeaveTypeId
    WHERE lr.RequestId = @RequestId;

    IF @OwnerId IS NULL BEGIN ROLLBACK; THROW 50001, N'Leave request not found.', 1; END
    IF @OwnerId = @ReviewerId BEGIN ROLLBACK; THROW 50002, N'You cannot review your own leave request.', 1; END
    IF @IsAdmin = 0 AND (@OwnerManagerId IS NULL OR @OwnerManagerId <> @ReviewerId)
    BEGIN ROLLBACK; THROW 50002, N'You are not the reporting manager for this request.', 1; END
    IF @Status <> 1 BEGIN ROLLBACK; THROW 50003, N'This request is no longer pending.', 1; END

    UPDATE dbo.LeaveRequests
    SET Status = CASE WHEN @Approve = 1 THEN 2 ELSE 3 END,
        ReviewerId = @ReviewerId, ReviewedAt = SYSUTCDATETIME(), ReviewComment = NULLIF(LTRIM(RTRIM(@Comment)), N'')
    WHERE RequestId = @RequestId;

    SELECT @ReviewerName = FirstName + N' ' + LastName FROM dbo.Users WHERE UserId = @ReviewerId;

    INSERT dbo.Notifications (UserId, [Type], Title, [Message], LeaveRequestId)
    VALUES (@OwnerId,
            CASE WHEN @Approve = 1 THEN N'LeaveApproved' ELSE N'LeaveRejected' END,
            CASE WHEN @Approve = 1 THEN N'Leave approved' ELSE N'Leave rejected' END,
            N'Your ' + @TypeName + N' leave ('
              + CONVERT(NVARCHAR(11), @Start, 106)
              + CASE WHEN @End <> @Start THEN N' - ' + CONVERT(NVARCHAR(11), @End, 106) ELSE N'' END
              + N') was ' + CASE WHEN @Approve = 1 THEN N'approved' ELSE N'rejected' END
              + N' by ' + @ReviewerName + N'.'
              + CASE WHEN NULLIF(LTRIM(RTRIM(@Comment)), N'') IS NOT NULL THEN N' Comment: ' + LTRIM(RTRIM(@Comment)) ELSE N'' END,
            @RequestId);

    -- The "new leave request" alerts for this request are handled now, for every approver.
    UPDATE dbo.Notifications SET IsRead = 1
    WHERE LeaveRequestId = @RequestId AND [Type] = N'LeaveApplied' AND IsRead = 0;

    COMMIT;

    EXEC dbo.usp_Leave_GetById @RequestId;
END
GO

-- Employees can cancel their own request while it is still pending.
CREATE OR ALTER PROCEDURE dbo.usp_Leave_Cancel
    @RequestId INT,
    @UserId    INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @OwnerId INT, @Status TINYINT;
    BEGIN TRAN;
    SELECT @OwnerId = UserId, @Status = Status
    FROM dbo.LeaveRequests WITH (UPDLOCK, HOLDLOCK) WHERE RequestId = @RequestId;

    IF @OwnerId IS NULL OR @OwnerId <> @UserId BEGIN ROLLBACK; THROW 50001, N'Leave request not found.', 1; END
    IF @Status <> 1 BEGIN ROLLBACK; THROW 50003, N'Only pending requests can be cancelled.', 1; END

    UPDATE dbo.LeaveRequests SET Status = 4 WHERE RequestId = @RequestId;
    UPDATE dbo.Notifications SET IsRead = 1
    WHERE LeaveRequestId = @RequestId AND [Type] = N'LeaveApplied' AND IsRead = 0;
    COMMIT;

    EXEC dbo.usp_Leave_GetById @RequestId;
END
GO

-- Admin view: every active user x leave type with the allocation and usage for a year.
CREATE OR ALTER PROCEDURE dbo.usp_Leave_GetAllocations
    @Year INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.EmployeeCode, u.FirstName + N' ' + u.LastName AS EmployeeName,
           lt.LeaveTypeId, lt.Name AS LeaveTypeName,
           COALESCE(b.AllocatedDays, lt.DefaultDays) AS AllocatedDays,
           COALESCE(SUM(CASE WHEN lr.Status = 2 THEN lr.Days END), 0) AS UsedDays,
           COALESCE(SUM(CASE WHEN lr.Status = 1 THEN lr.Days END), 0) AS PendingDays
    FROM dbo.Users u
    CROSS JOIN dbo.LeaveTypes lt
    LEFT JOIN dbo.LeaveBalances b
           ON b.UserId = u.UserId AND b.LeaveTypeId = lt.LeaveTypeId AND b.[Year] = @Year
    LEFT JOIN dbo.LeaveRequests lr
           ON lr.UserId = u.UserId AND lr.LeaveTypeId = lt.LeaveTypeId AND YEAR(lr.StartDate) = @Year
    WHERE u.IsActive = 1
    GROUP BY u.UserId, u.EmployeeCode, u.FirstName, u.LastName, lt.LeaveTypeId, lt.Name, b.AllocatedDays, lt.DefaultDays
    ORDER BY u.EmployeeCode, lt.LeaveTypeId;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leave_SetAllocation
    @UserId        INT,
    @LeaveTypeId   INT,
    @Year          INT,
    @AllocatedDays DECIMAL(5,1)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE UserId = @UserId AND IsActive = 1) THROW 50001, N'User not found.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.LeaveTypes WHERE LeaveTypeId = @LeaveTypeId) THROW 50001, N'Leave type not found.', 1;
    IF @AllocatedDays < 0 THROW 50004, N'Allocation cannot be negative.', 1;

    DECLARE @Committed DECIMAL(6,1) = (SELECT COALESCE(SUM(Days), 0) FROM dbo.LeaveRequests
        WHERE UserId = @UserId AND LeaveTypeId = @LeaveTypeId AND Status IN (1, 2) AND YEAR(StartDate) = @Year);
    IF @AllocatedDays < @Committed
    BEGIN
        DECLARE @Msg NVARCHAR(200) = N'Allocation cannot be below the ' + CONVERT(NVARCHAR(10), @Committed)
                                   + N' day(s) already approved or pending.';
        THROW 50004, @Msg, 1;
    END

    MERGE dbo.LeaveBalances AS t
    USING (SELECT @UserId AS UserId, @LeaveTypeId AS LeaveTypeId, @Year AS [Year]) AS s
       ON t.UserId = s.UserId AND t.LeaveTypeId = s.LeaveTypeId AND t.[Year] = s.[Year]
    WHEN MATCHED THEN UPDATE SET AllocatedDays = @AllocatedDays
    WHEN NOT MATCHED THEN INSERT (UserId, LeaveTypeId, [Year], AllocatedDays) VALUES (@UserId, @LeaveTypeId, @Year, @AllocatedDays);
END
GO

-- ---- Notifications ----

CREATE OR ALTER PROCEDURE dbo.usp_Notification_GetForUser
    @UserId INT,
    @Top    INT = 50
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Top) NotificationId, [Type], Title, [Message], LeaveRequestId, IsRead, CreatedAt
    FROM dbo.Notifications
    WHERE UserId = @UserId
    ORDER BY CreatedAt DESC, NotificationId DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Notification_GetUnreadCount
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT(*) AS UnreadCount FROM dbo.Notifications WHERE UserId = @UserId AND IsRead = 0;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Notification_MarkRead
    @NotificationId INT,
    @UserId         INT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Notifications SET IsRead = 1 WHERE NotificationId = @NotificationId AND UserId = @UserId;
    SELECT @@ROWCOUNT AS Affected;
END
GO

CREATE OR ALTER PROCEDURE dbo.usp_Notification_MarkAllRead
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Notifications SET IsRead = 1 WHERE UserId = @UserId AND IsRead = 0;
END
GO
