using System.ComponentModel.DataAnnotations;
using Hrms.Api.Models;

namespace Hrms.Api.DTOs;

public sealed class ApplyLeaveRequest
{
    [Range(1, 3)]
    public int LeaveTypeId { get; set; }

    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsHalfDay { get; set; }

    [Required, MinLength(3), MaxLength(500)]
    public string Reason { get; set; } = "";
}

public sealed class ReviewLeaveRequest
{
    [MaxLength(500)]
    public string? Comment { get; set; }
}

public sealed class SetAllocationRequest
{
    public int UserId { get; set; }

    [Range(1, 3)]
    public int LeaveTypeId { get; set; }

    [Range(2000, 2100)]
    public int Year { get; set; }

    [Range(0, 365)]
    public decimal AllocatedDays { get; set; }
}

public sealed record LeaveTypeDto(int Id, string Name, decimal DefaultDays)
{
    public static LeaveTypeDto From(LeaveType t) => new(t.LeaveTypeId, t.Name, t.DefaultDays);
}

public sealed record LeaveBalanceDto(
    int LeaveTypeId, string LeaveTypeName, decimal Allocated, decimal Used, decimal Pending, decimal Remaining)
{
    public static LeaveBalanceDto From(LeaveBalance b) =>
        new(b.LeaveTypeId, b.LeaveTypeName, b.AllocatedDays, b.UsedDays, b.PendingDays, b.RemainingDays);
}

public sealed record LeaveAllocationDto(int UserId, string EmployeeCode, string EmployeeName, LeaveBalanceDto Balance)
{
    public static LeaveAllocationDto From(LeaveAllocation a) =>
        new(a.UserId, a.EmployeeCode, a.EmployeeName, LeaveBalanceDto.From(a.Balance));
}

public sealed record LeaveRequestDto(
    int Id,
    int UserId,
    string EmployeeCode,
    string EmployeeName,
    int LeaveTypeId,
    string LeaveTypeName,
    DateOnly StartDate,
    DateOnly EndDate,
    bool IsHalfDay,
    decimal Days,
    string Reason,
    string Status,
    string? ReviewerName,
    DateTime? ReviewedAt,
    string? ReviewComment,
    DateTime CreatedAt)
{
    public static LeaveRequestDto From(LeaveRequest r) => new(
        r.RequestId, r.UserId, r.EmployeeCode, r.EmployeeName, r.LeaveTypeId, r.LeaveTypeName,
        r.StartDate, r.EndDate, r.IsHalfDay, r.Days, r.Reason, r.Status.ToString(),
        r.ReviewerName,
        r.ReviewedAt is { } at ? DateTime.SpecifyKind(at, DateTimeKind.Utc) : null,
        r.ReviewComment,
        DateTime.SpecifyKind(r.CreatedAt, DateTimeKind.Utc));
}

public sealed record NotificationDto(
    int Id, string Type, string Title, string Message, int? LeaveRequestId, bool IsRead, DateTime CreatedAt)
{
    public static NotificationDto From(Notification n) => new(
        n.NotificationId, n.Type, n.Title, n.Message, n.LeaveRequestId, n.IsRead,
        DateTime.SpecifyKind(n.CreatedAt, DateTimeKind.Utc));
}

public sealed record UnreadCountDto(int Count);
