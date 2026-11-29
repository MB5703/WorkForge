namespace Hrms.Api.Models;

/// <summary>
/// Role IDs as stored in dbo.Roles (fixed values seeded by backend/db/002_users.sql).
/// Keep in sync with the table and with RoleId in frontend auth.models.ts.
/// Use nameof(UserRole.Admin) etc. in [Authorize(Roles = ...)]; the JWT role claim carries the name.
/// </summary>
public enum UserRole
{
    Admin = 1,
    Manager = 2,
    Employee = 3,
}
