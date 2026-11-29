using Hrms.Api.Data;
using Hrms.Api.Models;
using static Hrms.Api.Data.StoredProc;

namespace Hrms.Api.Repositories;

public interface INotificationRepository
{
    Task<IReadOnlyList<Notification>> GetForUserAsync(int userId, int top = 50, CancellationToken ct = default);
    Task<int> GetUnreadCountAsync(int userId, CancellationToken ct = default);
    Task<bool> MarkReadAsync(int notificationId, int userId, CancellationToken ct = default);
    Task MarkAllReadAsync(int userId, CancellationToken ct = default);
}

/// <summary>ADO.NET access to dbo.Notifications (backend/db/007_leave_procedures.sql).</summary>
public sealed class NotificationRepository(ISqlConnectionFactory connections) : INotificationRepository
{
    public async Task<IReadOnlyList<Notification>> GetForUserAsync(int userId, int top = 50, CancellationToken ct = default) =>
        await QueryAsync(connections, "dbo.usp_Notification_GetForUser", r => new Notification
        {
            NotificationId = r.GetInt("NotificationId"),
            Type = r.GetStr("Type"),
            Title = r.GetStr("Title"),
            Message = r.GetStr("Message"),
            LeaveRequestId = r.GetNullableInt("LeaveRequestId"),
            IsRead = r.GetBoolean(r.GetOrdinal("IsRead")),
            CreatedAt = r.GetDateTime(r.GetOrdinal("CreatedAt")),
        }, ct, Int("@UserId", userId), Int("@Top", top));

    public async Task<int> GetUnreadCountAsync(int userId, CancellationToken ct = default) =>
        (await QueryAsync(connections, "dbo.usp_Notification_GetUnreadCount",
            r => r.GetInt("UnreadCount"), ct, Int("@UserId", userId))).First();

    public async Task<bool> MarkReadAsync(int notificationId, int userId, CancellationToken ct = default) =>
        (await QueryAsync(connections, "dbo.usp_Notification_MarkRead", r => r.GetInt("Affected"), ct,
            Int("@NotificationId", notificationId), Int("@UserId", userId))).First() > 0;

    public Task MarkAllReadAsync(int userId, CancellationToken ct = default) =>
        ExecuteAsync(connections, "dbo.usp_Notification_MarkAllRead", ct, Int("@UserId", userId));
}
