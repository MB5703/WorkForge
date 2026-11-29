using System.Data;
using Hrms.Api.Data;
using Hrms.Api.Models;
using Microsoft.Data.SqlClient;

namespace Hrms.Api.Repositories;

public interface IUserRepository
{
    Task<User?> GetByEmailAsync(string email, CancellationToken ct = default);
    Task<User?> GetByIdAsync(int userId, CancellationToken ct = default);
    Task UpdateLastLoginAsync(int userId, CancellationToken ct = default);
}

/// <summary>ADO.NET access to dbo.Users via stored procedures (backend/db/003_auth_procedures.sql).</summary>
public sealed class UserRepository(ISqlConnectionFactory connections) : IUserRepository
{
    public Task<User?> GetByEmailAsync(string email, CancellationToken ct = default) =>
        QuerySingleAsync("dbo.usp_User_GetByEmail",
            new SqlParameter("@Email", SqlDbType.NVarChar, 256) { Value = email }, ct);

    public Task<User?> GetByIdAsync(int userId, CancellationToken ct = default) =>
        QuerySingleAsync("dbo.usp_User_GetById",
            new SqlParameter("@UserId", SqlDbType.Int) { Value = userId }, ct);

    public async Task UpdateLastLoginAsync(int userId, CancellationToken ct = default)
    {
        await using var conn = connections.Create();
        await using var cmd = new SqlCommand("dbo.usp_User_UpdateLastLogin", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.Add(new SqlParameter("@UserId", SqlDbType.Int) { Value = userId });
        await conn.OpenAsync(ct);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private async Task<User?> QuerySingleAsync(string procedure, SqlParameter parameter, CancellationToken ct)
    {
        await using var conn = connections.Create();
        await using var cmd = new SqlCommand(procedure, conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.Add(parameter);
        await conn.OpenAsync(ct);
        await using var reader = await cmd.ExecuteReaderAsync(CommandBehavior.SingleRow, ct);
        return await reader.ReadAsync(ct) ? Map(reader) : null;
    }

    private static User Map(SqlDataReader r) => new()
    {
        UserId = r.GetInt32(r.GetOrdinal("UserId")),
        EmployeeCode = r.GetString(r.GetOrdinal("EmployeeCode")),
        FirstName = r.GetString(r.GetOrdinal("FirstName")),
        LastName = r.GetString(r.GetOrdinal("LastName")),
        Email = r.GetString(r.GetOrdinal("Email")),
        PasswordHash = r.GetString(r.GetOrdinal("PasswordHash")),
        RoleId = (UserRole)r.GetInt32(r.GetOrdinal("RoleId")),
        RoleName = r.GetString(r.GetOrdinal("RoleName")),
        ManagerId = r.IsDBNull(r.GetOrdinal("ManagerId")) ? null : r.GetInt32(r.GetOrdinal("ManagerId")),
        IsActive = r.GetBoolean(r.GetOrdinal("IsActive")),
        CreatedAt = r.GetDateTime(r.GetOrdinal("CreatedAt")),
        LastLoginAt = r.IsDBNull(r.GetOrdinal("LastLoginAt")) ? null : r.GetDateTime(r.GetOrdinal("LastLoginAt")),
    };
}
