using Hrms.Api.DTOs;
using Hrms.Api.Repositories;
using Hrms.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Hrms.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    IAuthService auth,
    IJwtTokenService tokens,
    IUserRepository users,
    IOptions<JwtOptions> jwtOptions) : ControllerBase
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    /// <summary>Validates credentials and sets the JWT in an HttpOnly cookie.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        var user = await auth.ValidateCredentialsAsync(request.Email, request.Password, ct);
        if (user is null)
        {
            return Problem(
                title: "Invalid email or password.",
                statusCode: StatusCodes.Status401Unauthorized);
        }

        var expiresAt = request.RememberMe
            ? DateTimeOffset.UtcNow.AddDays(_jwt.RememberMeDays)
            : DateTimeOffset.UtcNow.AddMinutes(_jwt.ExpiryMinutes);

        var token = tokens.CreateToken(user, expiresAt);

        Response.Cookies.Append(_jwt.CookieName, token, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,                 // browsers allow Secure cookies on http://localhost
            SameSite = SameSiteMode.Strict,
            Path = "/",
            // Session cookie unless "remember me"; the JWT itself still expires.
            Expires = request.RememberMe ? expiresAt : null,
            IsEssential = true,
        });

        return Ok(UserDto.From(user));
    }

    /// <summary>Clears the auth cookie.</summary>
    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult Logout()
    {
        Response.Cookies.Delete(_jwt.CookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/",
        });
        return NoContent();
    }

    /// <summary>Returns the signed-in user (used by the frontend to restore the session).</summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        if (User.GetUserId() is not { } userId)
            return Unauthorized();

        var user = await users.GetByIdAsync(userId, ct);
        if (user is null || !user.IsActive)
            return Unauthorized();

        return Ok(UserDto.From(user));
    }
}
