using Hrms.Api.Data;
using Hrms.Api.Models;
using Microsoft.Data.SqlClient;
using static Hrms.Api.Data.StoredProc;

namespace Hrms.Api.Repositories;

public interface ILeaveRepository
{
    Task<IReadOnlyList<LeaveType>> GetTypesAsync(CancellationToken ct = default);
    Task<IReadOnlyList<LeaveBalance>> GetBalancesAsync(int userId, int year, CancellationToken ct = default);
    Task<LeaveRequest> ApplyAsync(int userId, int leaveTypeId, DateOnly start, DateOnly end, bool isHalfDay,
        decimal days, string reason, CancellationToken ct = default);
    Task<IReadOnlyList<LeaveRequest>> GetMineAsync(int userId, CancellationToken ct = default);
    Task<IReadOnlyList<LeaveRequest>> GetForApproverAsync(int approverId, bool isAdmin, LeaveStatus? status,
        CancellationToken ct = default);
    Task<LeaveRequest> DecideAsync(int requestId, int reviewerId, bool isAdmin, bool approve, string? comment,
        CancellationToken ct = default);
    Task<LeaveRequest> CancelAsync(int requestId, int userId, CancellationToken ct = default);
    Task<IReadOnlyList<LeaveAllocation>> GetAllocationsAsync(int year, CancellationToken ct = default);
    Task SetAllocationAsync(int userId, int leaveTypeId, int year, decimal allocatedDays, CancellationToken ct = default);
}

/// <summary>ADO.NET access to leave tables via stored procedures (backend/db/007_leave_procedures.sql).</summary>
public sealed class LeaveRepository(ISqlConnectionFactory connections) : ILeaveRepository
{
    public async Task<IReadOnlyList<LeaveType>> GetTypesAsync(CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Leave_GetTypes", r => new LeaveType
        {
            LeaveTypeId = r.GetInt("LeaveTypeId"),
            Name = r.GetStr("Name"),
            DefaultDays = r.GetDec("DefaultDays"),
        }, ct);

    public async Task<IReadOnlyList<LeaveBalance>> GetBalancesAsync(int userId, int year, CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Leave_GetBalances", MapBalance, ct,
            Int("@UserId", userId), Int("@Year", year));

    public async Task<LeaveRequest> ApplyAsync(int userId, int leaveTypeId, DateOnly start, DateOnly end,
        bool isHalfDay, decimal days, string reason, CancellationToken ct = default) =>
        (await QuerySingleAsync(connections, "dbo.usp_Leave_Apply", MapRequest, ct,
            Int("@UserId", userId), Int("@LeaveTypeId", leaveTypeId),
            Date("@StartDate", start), Date("@EndDate", end), Bit("@IsHalfDay", isHalfDay),
            Decimal("@Days", days, 4, 1), NVarChar("@Reason", reason, 500)))!;

    public async Task<IReadOnlyList<LeaveRequest>> GetMineAsync(int userId, CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Leave_GetMine", MapRequest, ct, Int("@UserId", userId));

    public async Task<IReadOnlyList<LeaveRequest>> GetForApproverAsync(int approverId, bool isAdmin,
        LeaveStatus? status, CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Leave_GetForApprover", MapRequest, ct,
            Int("@ApproverId", approverId), Bit("@IsAdmin", isAdmin),
            new SqlParameter("@Status", System.Data.SqlDbType.TinyInt) { Value = status is null ? DBNull.Value : (byte)status });

    public async Task<LeaveRequest> DecideAsync(int requestId, int reviewerId, bool isAdmin, bool approve,
        string? comment, CancellationToken ct = default) =>
        (await QuerySingleAsync(connections, "dbo.usp_Leave_Decide", MapRequest, ct,
            Int("@RequestId", requestId), Int("@ReviewerId", reviewerId), Bit("@IsAdmin", isAdmin),
            Bit("@Approve", approve), NVarChar("@Comment", comment, 500)))!;

    public async Task<LeaveRequest> CancelAsync(int requestId, int userId, CancellationToken ct = default) =>
        (await QuerySingleAsync(connections, "dbo.usp_Leave_Cancel", MapRequest, ct,
            Int("@RequestId", requestId), Int("@UserId", userId)))!;

    public async Task<IReadOnlyList<LeaveAllocation>> GetAllocationsAsync(int year, CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Leave_GetAllocations", r => new LeaveAllocation
        {
            UserId = r.GetInt("UserId"),
            EmployeeCode = r.GetStr("EmployeeCode"),
            EmployeeName = r.GetStr("EmployeeName"),
            Balance = MapBalance(r),
        }, ct, Int("@Year", year));

    public Task SetAllocationAsync(int userId, int leaveTypeId, int year, decimal allocatedDays,
        CancellationToken ct = default) =>
        ExecuteAsync(connections, "dbo.usp_Leave_SetAllocation", ct,
            Int("@UserId", userId), Int("@LeaveTypeId", leaveTypeId), Int("@Year", year),
            Decimal("@AllocatedDays", allocatedDays, 5, 1));

    private static LeaveBalance MapBalance(SqlDataReader r) => new()
    {
        LeaveTypeId = r.GetInt("LeaveTypeId"),
        LeaveTypeName = r.GetStr("LeaveTypeName"),
        AllocatedDays = r.GetDec("AllocatedDays"),
        UsedDays = r.GetDec("UsedDays"),
        PendingDays = r.GetDec("PendingDays"),
    };

    private static LeaveRequest MapRequest(SqlDataReader r) => new()
    {
        RequestId = r.GetInt("RequestId"),
        UserId = r.GetInt("UserId"),
        EmployeeCode = r.GetStr("EmployeeCode"),
        EmployeeName = r.GetStr("EmployeeName"),
        LeaveTypeId = r.GetInt("LeaveTypeId"),
        LeaveTypeName = r.GetStr("LeaveTypeName"),
        StartDate = r.GetDateOnly("StartDate"),
        EndDate = r.GetDateOnly("EndDate"),
        IsHalfDay = r.GetBoolean(r.GetOrdinal("IsHalfDay")),
        Days = r.GetDec("Days"),
        Reason = r.GetStr("Reason"),
        Status = (LeaveStatus)r.GetByte(r.GetOrdinal("Status")),
        ReviewerId = r.GetNullableInt("ReviewerId"),
        ReviewerName = r.GetNullableStr("ReviewerName"),
        ReviewedAt = r.GetNullableDateTime("ReviewedAt"),
        ReviewComment = r.GetNullableStr("ReviewComment"),
        CreatedAt = r.GetDateTime(r.GetOrdinal("CreatedAt")),
    };
}
