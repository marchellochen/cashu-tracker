using Cashu.Api.Controllers;
using Cashu.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Cashu.Tests;

public class SummaryControllerTests
{
    [Fact]
    public async Task Get_SummarisesOnlyTheLoggedInUsersExpenses()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var aliceCategory = TestHelpers.AddCategory(db, alice);

        var bobCategory = TestHelpers.AddCategory(db, bob);

        TestHelpers.AddExpense(db, alice, aliceCategory, 1000, new DateTime(2026, 11, 5));
        TestHelpers.AddExpense(db, alice, aliceCategory, 500, new DateTime(2026, 11, 9));
        TestHelpers.AddExpense(db, bob, bobCategory, 99999, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new SummaryController(db), alice.Id);

        var result = await controller.Get("2026-11");

        Assert.NotNull(result.Value);
        Assert.Equal(1500, result.Value.Total);
        Assert.Equal(2, result.Value.Count);
    }

    [Fact]
    public async Task Get_ReportsBudgetsIncludingCategoriesWithNoSpending()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var food = TestHelpers.AddCategory(db, user, "Food", 1000000);

        TestHelpers.AddCategory(db, user, "Transport", 500000);

        TestHelpers.AddCategory(db, user, "Other");

        TestHelpers.AddExpense(db, user, food, 900000, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new SummaryController(db), user.Id);

        var result = await controller.Get("2026-11");

        Assert.NotNull(result.Value);
        Assert.Equal(2, result.Value.Budgets.Count);
        Assert.Equal("Food", result.Value.Budgets[0].CategoryName);
        Assert.Equal(BudgetStatus.Near, result.Value.Budgets[0].Status);
        Assert.Equal("Transport", result.Value.Budgets[1].CategoryName);
        Assert.Equal(0, result.Value.Budgets[1].Spent);
    }

    [Fact]
    public async Task Get_DoesNotCountOtherMonthsOrOtherUsersAgainstABudget()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var aliceFood = TestHelpers.AddCategory(db, alice, "Food", 100000);

        var bobFood = TestHelpers.AddCategory(db, bob, "Food", 100000);

        TestHelpers.AddExpense(db, alice, aliceFood, 20000, new DateTime(2026, 11, 5));
        TestHelpers.AddExpense(db, alice, aliceFood, 90000, new DateTime(2026, 10, 5));
        TestHelpers.AddExpense(db, bob, bobFood, 99999, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new SummaryController(db), alice.Id);

        var result = await controller.Get("2026-11");

        Assert.NotNull(result.Value);

        var budget = Assert.Single(result.Value.Budgets);

        Assert.Equal(20000, budget.Spent);
        Assert.Equal(BudgetStatus.Ok, budget.Status);
    }

    [Fact]
    public async Task Get_RejectsAMissingOrInvalidMonth()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new SummaryController(db), user.Id);

        var result = await controller.Get(null);

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }
}
