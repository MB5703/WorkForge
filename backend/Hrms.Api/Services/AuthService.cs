using Hrms.Api.Models;
using Hrms.Api.Repositories;

namespace Hrms.Api.Services;

public interface IAuthService
{
    /// <summary>Returns the user when the credentials are valid and the account is active; otherwise null.</summary>
    Task<User?> ValidateCredentialsAsync(string email, string password, CancellationToken ct = default);
}

public sealed class AuthService(IUserRepository users) : IAuthService
{
    // Verified when the email is unknown so response time does not reveal which emails exist.
    private static readonly string DummyHash = BCrypt.Net.BCrypt.HashPassword("not-a-real-password", 11);

    public async Task<User?> ValidateCredentialsAsync(string email, string password, CancellationToken ct = default)
    {
        var user = await users.GetByEmailAsync(email.Trim(), ct);

        if (user is null)
        {
            BCrypt.Net.BCrypt.Verify(password, DummyHash);
            return null;
        }

        if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash) || !user.IsActive)
            return null;

        await users.UpdateLastLoginAsync(user.UserId, ct);
        return user;
    }
}
