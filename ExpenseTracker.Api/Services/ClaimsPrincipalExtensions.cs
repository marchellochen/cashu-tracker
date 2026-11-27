using System.Security.Claims;

namespace ExpenseTracker.Api.Services;

public static class ClaimsPrincipalExtensions
{
    // The JWT stores the user's id in the standard "sub" claim
    public const string UserIdClaimType = "sub";

    public static int GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(UserIdClaimType);

        if (!int.TryParse(value, out var userId))
        {
            throw new InvalidOperationException("The token does not contain a valid user id.");
        }

        return userId;
    }
}
