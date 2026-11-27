using System.Globalization;
using ExpenseTracker.Api.Dtos;

namespace ExpenseTracker.Api.Services;

public record SummaryRow(
    DateTime Date,
    decimal Amount,
    int CategoryId,
    string CategoryName,
    string CategoryColor);

public static class SummaryCalculator
{
    public const int MonthsInTrend = 6;

    // monthStart is the first day of the month to summarise. The rows may also
    // include earlier months, which are used for the trend.
    public static SummaryDto Build(DateTime monthStart, IEnumerable<SummaryRow> rows)
    {
        var allRows = rows.ToList();

        var currentRows = allRows
            .Where(row => row.Date.Year == monthStart.Year && row.Date.Month == monthStart.Month)
            .ToList();

        var byCategory = currentRows
            .GroupBy(row => new { row.CategoryId, row.CategoryName, row.CategoryColor })
            .Select(group => new CategoryTotalDto
            {
                CategoryId = group.Key.CategoryId,
                CategoryName = group.Key.CategoryName,
                CategoryColor = group.Key.CategoryColor,
                Total = group.Sum(row => row.Amount),
            })
            .OrderByDescending(total => total.Total)
            .ThenBy(total => total.CategoryName)
            .ToList();

        var firstTrendMonth = monthStart.AddMonths(-(MonthsInTrend - 1));

        var lastMonths = Enumerable
            .Range(0, MonthsInTrend)
            .Select(offset =>
            {
                var month = firstTrendMonth.AddMonths(offset);

                return new MonthTotalDto
                {
                    Month = month.ToString("yyyy-MM", CultureInfo.InvariantCulture),
                    Total = allRows
                        .Where(row => row.Date.Year == month.Year && row.Date.Month == month.Month)
                        .Sum(row => row.Amount),
                };
            })
            .ToList();

        return new SummaryDto
        {
            Month = monthStart.ToString("yyyy-MM", CultureInfo.InvariantCulture),
            Total = currentRows.Sum(row => row.Amount),
            Count = currentRows.Count,
            ByCategory = byCategory,
            LastMonths = lastMonths,
        };
    }
}
