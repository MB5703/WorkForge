using Hrms.Api.DTOs;
using Hrms.Api.Repositories;
using Hrms.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hrms.Api.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
public sealed class NotificationsController(INotificationRepository notifications) : ControllerBase
{
    private int CurrentUserId => User.GetUserId() ?? throw new UnauthorizedAccessException();

    [HttpGet]
    public async Task<ActionResult<IEnumerable<NotificationDto>>> List(CancellationToken ct) =>
        Ok((await notifications.GetForUserAsync(CurrentUserId, 50, ct)).Select(NotificationDto.From));

    [HttpGet("unread-count")]
    public async Task<ActionResult<UnreadCountDto>> UnreadCount(CancellationToken ct) =>
        Ok(new UnreadCountDto(await notifications.GetUnreadCountAsync(CurrentUserId, ct)));

    [HttpPost("{id:int}/read")]
    public async Task<IActionResult> MarkRead(int id, CancellationToken ct) =>
        await notifications.MarkReadAsync(id, CurrentUserId, ct) ? NoContent() : NotFound();

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken ct)
    {
        await notifications.MarkAllReadAsync(CurrentUserId, ct);
        return NoContent();
    }
}
