using ExpenseTracker.Api.Controllers;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace ExpenseTracker.Tests;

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
    public async Task Get_RejectsAMissingOrInvalidMonth()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new SummaryController(db), user.Id);

        var result = await controller.Get(null);

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }
}
