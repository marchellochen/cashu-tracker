using ExpenseTracker.Api.Services;
using Xunit;

namespace ExpenseTracker.Tests;

public class SummaryCalculatorTests
{
    private static SummaryRow Row(string date, decimal amount, int categoryId, string name)
    {
        return new SummaryRow(DateTime.Parse(date), amount, categoryId, name, "#000000");
    }

    [Fact]
    public void Build_TotalsTheSelectedMonthOnly()
    {
        var rows = new[]
        {
            Row("2026-11-02", 10000, 1, "Food"),
            Row("2026-11-20", 5000, 2, "Transport"),
            Row("2026-10-15", 99999, 1, "Food"),
        };

        var summary = SummaryCalculator.Build(new DateTime(2026, 11, 1), rows);

        Assert.Equal("2026-11", summary.Month);
        Assert.Equal(15000, summary.Total);
        Assert.Equal(2, summary.Count);
    }

    [Fact]
    public void Build_GroupsByCategoryLargestFirst()
    {
        var rows = new[]
        {
            Row("2026-11-02", 10000, 1, "Food"),
            Row("2026-11-03", 5000, 2, "Transport"),
            Row("2026-11-04", 12000, 2, "Transport"),
        };

        var summary = SummaryCalculator.Build(new DateTime(2026, 11, 1), rows);

        Assert.Equal(2, summary.ByCategory.Count);
        Assert.Equal("Transport", summary.ByCategory[0].CategoryName);
        Assert.Equal(17000, summary.ByCategory[0].Total);
        Assert.Equal("Food", summary.ByCategory[1].CategoryName);
    }

    [Fact]
    public void Build_TrendHasSixMonthsEndingAtTheSelectedMonth()
    {
        var rows = new[]
        {
            Row("2026-11-02", 10000, 1, "Food"),
            Row("2026-08-10", 4000, 1, "Food"),
        };

        var summary = SummaryCalculator.Build(new DateTime(2026, 11, 1), rows);

        Assert.Equal(6, summary.LastMonths.Count);
        Assert.Equal("2026-06", summary.LastMonths[0].Month);
        Assert.Equal("2026-11", summary.LastMonths[5].Month);
        Assert.Equal(4000, summary.LastMonths[2].Total);
        Assert.Equal(10000, summary.LastMonths[5].Total);
        Assert.Equal(0, summary.LastMonths[1].Total);
    }

    [Fact]
    public void Build_WithNoExpensesReturnsZeros()
    {
        var summary = SummaryCalculator.Build(new DateTime(2026, 11, 1), []);

        Assert.Equal(0, summary.Total);
        Assert.Equal(0, summary.Count);
        Assert.Empty(summary.ByCategory);
        Assert.Equal(6, summary.LastMonths.Count);
    }

    [Fact]
    public void Build_TrendCrossesYearBoundary()
    {
        var summary = SummaryCalculator.Build(new DateTime(2026, 2, 1), []);

        Assert.Equal("2025-09", summary.LastMonths[0].Month);
        Assert.Equal("2026-02", summary.LastMonths[5].Month);
    }
}
