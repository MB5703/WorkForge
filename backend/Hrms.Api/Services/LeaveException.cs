using Microsoft.AspNetCore.Diagnostics;

namespace Hrms.Api.Services;

public enum LeaveError
{
    NotFound,
    Forbidden,
    Conflict,
    Invalid,
}

/// <summary>A leave business-rule failure (raised by the service or by THROW 5000x in the stored procedures).</summary>
public sealed class LeaveException(LeaveError error, string message) : Exception(message)
{
    public LeaveError Error { get; } = error;

    /// <summary>Maps the SQL THROW numbers in backend/db/007_leave_procedures.sql.</summary>
    public static LeaveException? FromSqlNumber(int number, string message) => number switch
    {
        50001 => new(LeaveError.NotFound, message),
        50002 => new(LeaveError.Forbidden, message),
        50003 => new(LeaveError.Conflict, message),
        50004 => new(LeaveError.Invalid, message),
        _ => null,
    };
}

/// <summary>Turns a <see cref="LeaveException"/> into a ProblemDetails response.</summary>
public sealed class LeaveExceptionHandler(IProblemDetailsService problems) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        if (exception is not LeaveException ex)
            return false;

        context.Response.StatusCode = ex.Error switch
        {
            LeaveError.NotFound => StatusCodes.Status404NotFound,
            LeaveError.Forbidden => StatusCodes.Status403Forbidden,
            LeaveError.Conflict => StatusCodes.Status409Conflict,
            _ => StatusCodes.Status400BadRequest,
        };

        return await problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            Exception = ex,
            ProblemDetails = { Title = ex.Message, Status = context.Response.StatusCode },
        });
    }
}
