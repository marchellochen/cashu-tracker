using Cashu.Api.Dtos;
using Cashu.Api.Models;
using Cashu.Api.Services;
using Xunit;

namespace Cashu.Tests;

public class BudgetCalculatorTests
{
    private static BudgetCategory Budget(int id, string name, decimal budget)
    {
        return new BudgetCategory(id, name, "#000000", budget);
    }

    private static CategoryTotalDto Total(int id, string name, decimal total)
    {
        return new CategoryTotalDto
        {
            CategoryId = id,
            CategoryName = name,
            CategoryColor = "#000000",
            Total = total,
        };
    }

    [Theory]
    [InlineData(0, BudgetStatus.Ok)]
    [InlineData(79999, BudgetStatus.Ok)]
    [InlineData(80000, BudgetStatus.Near)]
    [InlineData(100000, BudgetStatus.Near)]
    [InlineData(100001, BudgetStatus.Over)]
    public void GetStatus_UsesTheEightyPercentAndFullBudgetLimits(int spent, BudgetStatus expected)
    {
        Assert.Equal(expected, BudgetCalculator.GetStatus(spent, 100000));
    }

    [Fact]
    public void Build_ComparesEachBudgetWithTheMonthsSpending()
    {
        var statuses = BudgetCalculator.Build(
            [Budget(1, "Food", 1000000)],
            [Total(1, "Food", 250000)]);

        var status = Assert.Single(statuses);

        Assert.Equal(1000000, status.Budget);
        Assert.Equal(250000, status.Spent);
        Assert.Equal(750000, status.Remaining);
        Assert.Equal(25, status.PercentUsed);
        Assert.Equal(BudgetStatus.Ok, status.Status);
    }

    [Fact]
    public void Build_ShowsANegativeRemainingAndOverPercentWhenOverBudget()
    {
        var statuses = BudgetCalculator.Build(
            [Budget(1, "Food", 200000)],
            [Total(1, "Food", 300000)]);

        var status = Assert.Single(statuses);

        Assert.Equal(-100000, status.Remaining);
        Assert.Equal(150, status.PercentUsed);
        Assert.Equal(BudgetStatus.Over, status.Status);
    }

    [Fact]
    public void Build_TreatsACategoryWithNoSpendingAsZeroSpent()
    {
        var statuses = BudgetCalculator.Build(
            [Budget(1, "Food", 200000)],
            []);

        var status = Assert.Single(statuses);

        Assert.Equal(0, status.Spent);
        Assert.Equal(200000, status.Remaining);
        Assert.Equal(0, status.PercentUsed);
        Assert.Equal(BudgetStatus.Ok, status.Status);
    }

    [Fact]
    public void Build_IgnoresSpendingOnCategoriesWithoutABudget()
    {
        var statuses = BudgetCalculator.Build(
            [Budget(1, "Food", 200000)],
            [Total(2, "Games", 999999)]);

        var status = Assert.Single(statuses);

        Assert.Equal("Food", status.CategoryName);
        Assert.Equal(0, status.Spent);
    }

    [Fact]
    public void Build_PutsTheMostUsedBudgetsFirst()
    {
        var statuses = BudgetCalculator.Build(
            [
                Budget(1, "Food", 100000),
                Budget(2, "Transport", 100000),
                Budget(3, "Shopping", 100000),
            ],
            [
                Total(1, "Food", 30000),
                Total(2, "Transport", 120000),
                Total(3, "Shopping", 85000),
            ]);

        Assert.Equal(
            new[] { "Transport", "Shopping", "Food" },
            statuses.Select(status => status.CategoryName));
    }
}
