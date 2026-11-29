namespace Hrms.Api.Models;

public sealed class User
{
    public int UserId { get; init; }
    public required string EmployeeCode { get; init; }
    public required string FirstName { get; init; }
    public required string LastName { get; init; }
    public required string Email { get; init; }
    public required string PasswordHash { get; init; }
    public UserRole RoleId { get; init; }
    /// <summary>Role name from dbo.Roles (e.g. "Admin").</summary>
    public required string RoleName { get; init; }
    public int? ManagerId { get; init; }
    public bool IsActive { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime? LastLoginAt { get; init; }

    public string FullName => $"{FirstName} {LastName}";
}
