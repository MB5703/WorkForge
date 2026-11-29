-- 008_seed_leave.sql
-- Gives every active user the default yearly allocation for the current year. Safe to re-run
-- (existing rows, including admin overrides, are never touched). A missing row still falls
-- back to LeaveTypes.DefaultDays in the procedures, so new joiners work before this is re-run.
USE HRMS;
GO

INSERT dbo.LeaveBalances (UserId, LeaveTypeId, [Year], AllocatedDays)
SELECT u.UserId, lt.LeaveTypeId, YEAR(SYSUTCDATETIME()), lt.DefaultDays
FROM dbo.Users u
CROSS JOIN dbo.LeaveTypes lt
WHERE u.IsActive = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.LeaveBalances b
                  WHERE b.UserId = u.UserId AND b.LeaveTypeId = lt.LeaveTypeId AND b.[Year] = YEAR(SYSUTCDATETIME()));
GO
