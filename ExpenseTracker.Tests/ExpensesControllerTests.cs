using ExpenseTracker.Api.Controllers;
using ExpenseTracker.Api.Dtos;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace ExpenseTracker.Tests;

public class ExpensesControllerTests
{
    [Fact]
    public async Task Create_SavesExpenseForOwnCategory()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.Create(new SaveExpenseDto
        {
            Amount = 25000,
            Date = new DateTime(2026, 11, 3, 14, 30, 0),
            Note = "  Lunch  ",
            CategoryId = category.Id,
        });

        var created = Assert.IsType<CreatedResult>(result.Result);

        var dto = Assert.IsType<ExpenseDto>(created.Value);

        Assert.Equal("Lunch", dto.Note);
        Assert.Equal("Food", dto.CategoryName);
        Assert.Equal(new DateTime(2026, 11, 3), dto.Date);
        Assert.Single(db.Expenses);
    }

    [Fact]
    public async Task Create_RejectsACategoryOwnedBySomeoneElse()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var bobsCategory = TestHelpers.AddCategory(db, bob);

        var controller = TestHelpers.WithUser(new ExpensesController(db), alice.Id);

        var result = await controller.Create(new SaveExpenseDto
        {
            Amount = 1000,
            Date = new DateTime(2026, 11, 3),
            CategoryId = bobsCategory.Id,
        });

        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Empty(db.Expenses);
    }

    [Fact]
    public async Task GetAll_ReturnsOnlyTheUsersExpensesForTheMonth()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var aliceCategory = TestHelpers.AddCategory(db, alice);

        var bobCategory = TestHelpers.AddCategory(db, bob);

        TestHelpers.AddExpense(db, alice, aliceCategory, 1000, new DateTime(2026, 11, 5));
        TestHelpers.AddExpense(db, alice, aliceCategory, 2000, new DateTime(2026, 10, 5));
        TestHelpers.AddExpense(db, bob, bobCategory, 3000, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new ExpensesController(db), alice.Id);

        var result = await controller.GetAll("2026-11", null);

        Assert.NotNull(result.Value);

        var expense = Assert.Single(result.Value);

        Assert.Equal(1000, expense.Amount);
    }

    [Fact]
    public async Task GetAll_FiltersByCategory()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var food = TestHelpers.AddCategory(db, user, "Food");

        var transport = TestHelpers.AddCategory(db, user, "Transport");

        TestHelpers.AddExpense(db, user, food, 1000, new DateTime(2026, 11, 5));
        TestHelpers.AddExpense(db, user, transport, 2000, new DateTime(2026, 11, 6));

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(null, transport.Id);

        Assert.NotNull(result.Value);

        var expense = Assert.Single(result.Value);

        Assert.Equal("Transport", expense.CategoryName);
    }

    [Fact]
    public async Task GetAll_RejectsAnInvalidMonth()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll("November", null);

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task Delete_RemovesOwnExpense()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        var expense = TestHelpers.AddExpense(db, user, category, 1000, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.Delete(expense.Id);

        Assert.IsType<NoContentResult>(result);
        Assert.Empty(db.Expenses);
    }

    [Fact]
    public async Task Delete_ReturnsNotFoundForSomeoneElsesExpense()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var bobCategory = TestHelpers.AddCategory(db, bob);

        var bobExpense = TestHelpers.AddExpense(db, bob, bobCategory, 1000, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new ExpensesController(db), alice.Id);

        var result = await controller.Delete(bobExpense.Id);

        Assert.IsType<NotFoundResult>(result);
        Assert.Single(db.Expenses);
    }
}
