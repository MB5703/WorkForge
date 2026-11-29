using Hrms.Api.Models;
using Hrms.Api.Repositories;

namespace Hrms.Api.Services;

public interface ILeaveService
{
    Task<LeaveRequest> ApplyAsync(int userId, int leaveTypeId, DateOnly start, DateOnly end, bool isHalfDay,
        string reason, CancellationToken ct = default);
}

/// <summary>Leave rules that live in code (day counting). Balance, overlap and authority rules are enforced in the stored procedures.</summary>
public sealed class LeaveService(ILeaveRepository leave) : ILeaveService
{
    public async Task<LeaveRequest> ApplyAsync(int userId, int leaveTypeId, DateOnly start, DateOnly end,
        bool isHalfDay, string reason, CancellationToken ct = default)
    {
        if (!Enum.IsDefined((LeaveTypeId)leaveTypeId))
            throw new LeaveException(LeaveError.Invalid, "Unknown leave type.");
        if (end < start)
            throw new LeaveException(LeaveError.Invalid, "End date cannot be before the start date.");
        if (start.Year != end.Year)
            throw new LeaveException(LeaveError.Invalid, "A leave request must fall within one calendar year.");
        if (isHalfDay && start != end)
            throw new LeaveException(LeaveError.Invalid, "A half-day leave must be a single day.");

        var days = CountWorkingDays(start, end, isHalfDay);
        if (days <= 0)
            throw new LeaveException(LeaveError.Invalid, "The selected dates contain no working days (Mon-Fri).");

        return await leave.ApplyAsync(userId, leaveTypeId, start, end, isHalfDay, days, reason.Trim(), ct);
    }

    /// <summary>Mon-Fri days in the range; 0.5 for a half-day. The frontend mirrors this for its live preview.</summary>
    public static decimal CountWorkingDays(DateOnly start, DateOnly end, bool isHalfDay)
    {
        var count = 0;
        for (var d = start; d <= end; d = d.AddDays(1))
        {
            if (d.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday))
                count++;
        }
        return isHalfDay ? (count > 0 ? 0.5m : 0m) : count;
    }
}
