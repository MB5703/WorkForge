using Microsoft.Data.SqlClient;

namespace Hrms.Api.Data;

public interface ISqlConnectionFactory
{
    SqlConnection Create();
}

public sealed class SqlConnectionFactory(IConfiguration configuration) : ISqlConnectionFactory
{
    private readonly string _connectionString =
        configuration.GetConnectionString("HrmsDb")
        ?? throw new InvalidOperationException("Connection string 'HrmsDb' is not configured.");

    public SqlConnection Create() => new(_connectionString);
}
