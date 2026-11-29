namespace Hrms.Api.Models;

/// <summary>Mirrors dbo.LeaveTypes fixed IDs (and the TS LeaveTypeId enum).</summary>
public enum LeaveTypeId
{
    Privileged = 1,
    Sick = 2,
    Casual = 3,
}

/// <summary>Mirrors dbo.LeaveRequests.Status.</summary>
public enum LeaveStatus : byte
{
    Pending = 1,
    Approved = 2,
    Rejected = 3,
    Cancelled = 4,
}

public sealed class LeaveType
{
    public required int LeaveTypeId { get; init; }
    public required string Name { get; init; }
    public required decimal DefaultDays { get; init; }
}

/// <summary>Allocation and usage of one leave type for one user and year.</summary>
public sealed class LeaveBalance
{
    public required int LeaveTypeId { get; init; }
    public required string LeaveTypeName { get; init; }
    public required decimal AllocatedDays { get; init; }
    public required decimal UsedDays { get; init; }
    public required decimal PendingDays { get; init; }
    public decimal RemainingDays => AllocatedDays - UsedDays - PendingDays;
}

/// <summary>A balance row for a specific employee (admin allocation screen).</summary>
public sealed class LeaveAllocation
{
    public required int UserId { get; init; }
    public required string EmployeeCode { get; init; }
    public required string EmployeeName { get; init; }
    public required LeaveBalance Balance { get; init; }
}

public sealed class LeaveRequest
{
    public required int RequestId { get; init; }
    public required int UserId { get; init; }
    public required string EmployeeCode { get; init; }
    public required string EmployeeName { get; init; }
    public required int LeaveTypeId { get; init; }
    public required string LeaveTypeName { get; init; }
    public required DateOnly StartDate { get; init; }
    public required DateOnly EndDate { get; init; }
    public required bool IsHalfDay { get; init; }
    public required decimal Days { get; init; }
    public required string Reason { get; init; }
    public required LeaveStatus Status { get; init; }
    public int? ReviewerId { get; init; }
    public string? ReviewerName { get; init; }
    public DateTime? ReviewedAt { get; init; }
    public string? ReviewComment { get; init; }
    public required DateTime CreatedAt { get; init; }
}

public sealed class Notification
{
    public required int NotificationId { get; init; }
    public required string Type { get; init; }
    public required string Title { get; init; }
    public required string Message { get; init; }
    public int? LeaveRequestId { get; init; }
    public required bool IsRead { get; init; }
    public required DateTime CreatedAt { get; init; }
}
