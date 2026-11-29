using System.Data;
using Hrms.Api.Services;
using Microsoft.Data.SqlClient;

namespace Hrms.Api.Data;

/// <summary>Small ADO.NET helpers for calling stored procedures.</summary>
internal static class StoredProc
{
    public static async Task<List<T>> QueryAsync<T>(
        ISqlConnectionFactory connections, string procedure, Func<SqlDataReader, T> map,
        CancellationToken ct, params SqlParameter[] parameters)
    {
        try
        {
            await using var conn = connections.Create();
            await using var cmd = Build(conn, procedure, parameters);
            await conn.OpenAsync(ct);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            var rows = new List<T>();
            while (await reader.ReadAsync(ct))
                rows.Add(map(reader));
            return rows;
        }
        catch (SqlException ex) when (LeaveException.FromSqlNumber(ex.Number, ex.Message) is { } mapped)
        {
            throw mapped;
        }
    }

    public static async Task<T?> QuerySingleAsync<T>(
        ISqlConnectionFactory connections, string procedure, Func<SqlDataReader, T> map,
        CancellationToken ct, params SqlParameter[] parameters) where T : class =>
        (await QueryAsync(connections, procedure, map, ct, parameters)).FirstOrDefault();

    public static async Task ExecuteAsync(
        ISqlConnectionFactory connections, string procedure, CancellationToken ct, params SqlParameter[] parameters)
    {
        try
        {
            await using var conn = connections.Create();
            await using var cmd = Build(conn, procedure, parameters);
            await conn.OpenAsync(ct);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        catch (SqlException ex) when (LeaveException.FromSqlNumber(ex.Number, ex.Message) is { } mapped)
        {
            throw mapped;
        }
    }

    public static SqlParameter Int(string name, int value) => new(name, SqlDbType.Int) { Value = value };

    public static SqlParameter Date(string name, DateOnly value) =>
        new(name, SqlDbType.Date) { Value = value.ToDateTime(TimeOnly.MinValue) };

    public static SqlParameter Decimal(string name, decimal value, byte precision, byte scale) =>
        new(name, SqlDbType.Decimal) { Precision = precision, Scale = scale, Value = value };

    public static SqlParameter NVarChar(string name, string? value, int size) =>
        new(name, SqlDbType.NVarChar, size) { Value = (object?)value ?? DBNull.Value };

    public static SqlParameter Bit(string name, bool value) => new(name, SqlDbType.Bit) { Value = value };

    private static SqlCommand Build(SqlConnection conn, string procedure, SqlParameter[] parameters)
    {
        var cmd = new SqlCommand(procedure, conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddRange(parameters);
        return cmd;
    }

    // Reader helpers
    public static int GetInt(this SqlDataReader r, string col) => r.GetInt32(r.GetOrdinal(col));
    public static string GetStr(this SqlDataReader r, string col) => r.GetString(r.GetOrdinal(col));
    public static decimal GetDec(this SqlDataReader r, string col) => r.GetDecimal(r.GetOrdinal(col));
    public static DateOnly GetDateOnly(this SqlDataReader r, string col) =>
        DateOnly.FromDateTime(r.GetDateTime(r.GetOrdinal(col)));
    public static int? GetNullableInt(this SqlDataReader r, string col) =>
        r.IsDBNull(r.GetOrdinal(col)) ? null : r.GetInt32(r.GetOrdinal(col));
    public static string? GetNullableStr(this SqlDataReader r, string col) =>
        r.IsDBNull(r.GetOrdinal(col)) ? null : r.GetString(r.GetOrdinal(col));
    public static DateTime? GetNullableDateTime(this SqlDataReader r, string col) =>
        r.IsDBNull(r.GetOrdinal(col)) ? null : r.GetDateTime(r.GetOrdinal(col));
}
