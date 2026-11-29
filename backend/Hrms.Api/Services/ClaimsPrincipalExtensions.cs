using System.Security.Claims;
using Hrms.Api.Models;

namespace Hrms.Api.Services;

public static class ClaimsPrincipalExtensions
{
    /// <summary>The signed-in user's id (JWT <c>sub</c>), or null if the claim is missing.</summary>
    public static int? GetUserId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub"), out var id)
            ? id
            : null;

    public static bool IsAdmin(this ClaimsPrincipal user) => user.IsInRole(nameof(UserRole.Admin));
}
