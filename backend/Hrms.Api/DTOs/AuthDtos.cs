using System.ComponentModel.DataAnnotations;
using Hrms.Api.Models;

namespace Hrms.Api.DTOs;

public sealed class LoginRequest
{
    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = "";

    [Required, MaxLength(128)]
    public string Password { get; set; } = "";

    public bool RememberMe { get; set; }
}

public sealed record UserDto(
    int Id,
    string EmployeeCode,
    string FirstName,
    string LastName,
    string FullName,
    string Email,
    int RoleId,
    string Role)
{
    public static UserDto From(User u) =>
        new(u.UserId, u.EmployeeCode, u.FirstName, u.LastName, u.FullName, u.Email, (int)u.RoleId, u.RoleName);
}
