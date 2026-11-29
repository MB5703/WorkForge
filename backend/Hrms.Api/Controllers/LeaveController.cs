using Hrms.Api.DTOs;
using Hrms.Api.Models;
using Hrms.Api.Repositories;
using Hrms.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hrms.Api.Controllers;

/// <summary>Leave management. Business-rule failures surface as ProblemDetails via <see cref="LeaveExceptionHandler"/>.</summary>
[ApiController]
[Route("api/leave")]
[Authorize]
public sealed class LeaveController(ILeaveService service, ILeaveRepository leave) : ControllerBase
{
    private const string ApproverRoles = nameof(UserRole.Admin) + "," + nameof(UserRole.Manager);

    private int CurrentUserId => User.GetUserId() ?? throw new UnauthorizedAccessException();

    [HttpGet("types")]
    public async Task<ActionResult<IEnumerable<LeaveTypeDto>>> Types(CancellationToken ct) =>
        Ok((await leave.GetTypesAsync(ct)).Select(LeaveTypeDto.From));

    /// <summary>The signed-in user's allocation, used and pending days per leave type (defaults to the current year).</summary>
    [HttpGet("balance")]
    public async Task<ActionResult<IEnumerable<LeaveBalanceDto>>> Balance([FromQuery] int? year, CancellationToken ct) =>
        Ok((await leave.GetBalancesAsync(CurrentUserId, year ?? DateTime.UtcNow.Year, ct)).Select(LeaveBalanceDto.From));

    [HttpPost("requests")]
    [ProducesResponseType<LeaveRequestDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeaveRequestDto>> Apply(ApplyLeaveRequest request, CancellationToken ct)
    {
        var created = await service.ApplyAsync(CurrentUserId, request.LeaveTypeId, request.StartDate,
            request.EndDate, request.IsHalfDay, request.Reason, ct);
        return Created($"/api/leave/requests/{created.RequestId}", LeaveRequestDto.From(created));
    }

    [HttpGet("requests/mine")]
    public async Task<ActionResult<IEnumerable<LeaveRequestDto>>> Mine(CancellationToken ct) =>
        Ok((await leave.GetMineAsync(CurrentUserId, ct)).Select(LeaveRequestDto.From));

    [HttpPost("requests/{id:int}/cancel")]
    public async Task<ActionResult<LeaveRequestDto>> Cancel(int id, CancellationToken ct) =>
        Ok(LeaveRequestDto.From(await leave.CancelAsync(id, CurrentUserId, ct)));

    /// <summary>Requests from direct reports (all employees for admins). Omit <c>status</c> for the full history.</summary>
    [HttpGet("requests/team")]
    [Authorize(Roles = ApproverRoles)]
    public async Task<ActionResult<IEnumerable<LeaveRequestDto>>> Team([FromQuery] LeaveStatus? status, CancellationToken ct) =>
        Ok((await leave.GetForApproverAsync(CurrentUserId, User.IsAdmin(), status, ct)).Select(LeaveRequestDto.From));

    [HttpPost("requests/{id:int}/approve")]
    [Authorize(Roles = ApproverRoles)]
    public async Task<ActionResult<LeaveRequestDto>> Approve(int id, ReviewLeaveRequest request, CancellationToken ct) =>
        Ok(LeaveRequestDto.From(await leave.DecideAsync(id, CurrentUserId, User.IsAdmin(), true, request.Comment, ct)));

    [HttpPost("requests/{id:int}/reject")]
    [Authorize(Roles = ApproverRoles)]
    public async Task<ActionResult<LeaveRequestDto>> Reject(int id, ReviewLeaveRequest request, CancellationToken ct) =>
        Ok(LeaveRequestDto.From(await leave.DecideAsync(id, CurrentUserId, User.IsAdmin(), false, request.Comment, ct)));

    [HttpGet("admin/balances")]
    [Authorize(Roles = nameof(UserRole.Admin))]
    public async Task<ActionResult<IEnumerable<LeaveAllocationDto>>> Allocations([FromQuery] int? year, CancellationToken ct) =>
        Ok((await leave.GetAllocationsAsync(year ?? DateTime.UtcNow.Year, ct)).Select(LeaveAllocationDto.From));

    [HttpPut("admin/balances")]
    [Authorize(Roles = nameof(UserRole.Admin))]
    public async Task<IActionResult> SetAllocation(SetAllocationRequest request, CancellationToken ct)
    {
        await leave.SetAllocationAsync(request.UserId, request.LeaveTypeId, request.Year, request.AllocatedDays, ct);
        return NoContent();
    }
}
