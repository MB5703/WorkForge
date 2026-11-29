using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Hrms.Api.Models;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Hrms.Api.Services;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "WorkForge";
    public string Audience { get; set; } = "WorkForge";
    /// <summary>HS256 signing key, at least 32 characters. Keep it out of source control (user-secrets / env var).</summary>
    public string Key { get; set; } = "";
    public int ExpiryMinutes { get; set; } = 60;
    public int RememberMeDays { get; set; } = 7;
    public string CookieName { get; set; } = "wf_access";
}

public interface IJwtTokenService
{
    string CreateToken(User user, DateTimeOffset expiresAt);
}

public sealed class JwtTokenService(IOptions<JwtOptions> options) : IJwtTokenService
{
    private readonly JwtOptions _options = options.Value;

    public string CreateToken(User user, DateTimeOffset expiresAt)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.UserId.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Name, user.FullName),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new("emp_code", user.EmployeeCode),
            new(ClaimTypes.Role, user.RoleName),
            new("role_id", ((int)user.RoleId).ToString(), ClaimValueTypes.Integer32),
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.Key));
        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expiresAt.UtcDateTime,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
