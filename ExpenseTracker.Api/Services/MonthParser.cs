using System.Globalization;

namespace ExpenseTracker.Api.Services;

public static class MonthParser
{
    // "2026-11" -> 2026-11-01. Returns false for anything else.
    public static bool TryParse(string? month, out DateTime firstDay)
    {
        return DateTime.TryParseExact(
            month,
            "yyyy-MM",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out firstDay);
    }
}
