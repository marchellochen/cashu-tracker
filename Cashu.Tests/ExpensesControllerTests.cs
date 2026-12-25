using Cashu.Api.Controllers;
using Cashu.Api.Dtos;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Cashu.Tests;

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

        var result = await controller.GetAll(new ExpenseFilterDto { Month = "2026-11" });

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

        var result = await controller.GetAll(new ExpenseFilterDto { CategoryId = transport.Id });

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

        var result = await controller.GetAll(new ExpenseFilterDto { Month = "November" });

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task GetAll_FiltersByDateRangeIncludingBothEndDays()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        TestHelpers.AddExpense(db, user, category, 1000, new DateTime(2026, 11, 4));
        TestHelpers.AddExpense(db, user, category, 2000, new DateTime(2026, 11, 5));
        TestHelpers.AddExpense(db, user, category, 3000, new DateTime(2026, 11, 10));
        TestHelpers.AddExpense(db, user, category, 4000, new DateTime(2026, 11, 11));

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto
        {
            From = new DateTime(2026, 11, 5),
            To = new DateTime(2026, 11, 10),
        });

        Assert.NotNull(result.Value);
        Assert.Equal(new[] { 3000m, 2000m }, result.Value.Select(expense => expense.Amount));
    }

    [Fact]
    public async Task GetAll_FiltersByAmountRange()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        TestHelpers.AddExpense(db, user, category, 5000, new DateTime(2026, 11, 1));
        TestHelpers.AddExpense(db, user, category, 20000, new DateTime(2026, 11, 2));
        TestHelpers.AddExpense(db, user, category, 50000, new DateTime(2026, 11, 3));
        TestHelpers.AddExpense(db, user, category, 90000, new DateTime(2026, 11, 4));

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto
        {
            MinAmount = 20000,
            MaxAmount = 50000,
        });

        Assert.NotNull(result.Value);
        Assert.Equal(new[] { 50000m, 20000m }, result.Value.Select(expense => expense.Amount));
    }

    [Fact]
    public async Task GetAll_SearchesTheNoteIgnoringCase()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        TestHelpers.AddExpense(db, user, category, 1000, new DateTime(2026, 11, 1), "Lunch at Warteg");
        TestHelpers.AddExpense(db, user, category, 2000, new DateTime(2026, 11, 2), "Grab to campus");
        TestHelpers.AddExpense(db, user, category, 3000, new DateTime(2026, 11, 3));

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto { Search = "  warteg " });

        Assert.NotNull(result.Value);

        var expense = Assert.Single(result.Value);

        Assert.Equal(1000, expense.Amount);
    }

    [Fact]
    public async Task GetAll_CombinesFilters()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var food = TestHelpers.AddCategory(db, user, "Food");

        var transport = TestHelpers.AddCategory(db, user, "Transport");

        TestHelpers.AddExpense(db, user, food, 30000, new DateTime(2026, 11, 5), "Lunch");
        TestHelpers.AddExpense(db, user, food, 30000, new DateTime(2026, 10, 5), "Lunch");
        TestHelpers.AddExpense(db, user, transport, 30000, new DateTime(2026, 11, 6), "Lunch ride");
        TestHelpers.AddExpense(db, user, food, 8000, new DateTime(2026, 11, 7), "Lunch snack");

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto
        {
            Month = "2026-11",
            CategoryId = food.Id,
            MinAmount = 10000,
            Search = "lunch",
        });

        Assert.NotNull(result.Value);

        var expense = Assert.Single(result.Value);

        Assert.Equal(new DateTime(2026, 11, 5), expense.Date);
    }

    [Fact]
    public async Task GetAll_RejectsADateRangeThatEndsBeforeItStarts()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto
        {
            From = new DateTime(2026, 11, 10),
            To = new DateTime(2026, 11, 1),
        });

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task GetAll_RejectsAMinimumAmountAboveTheMaximum()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new ExpensesController(db), user.Id);

        var result = await controller.GetAll(new ExpenseFilterDto
        {
            MinAmount = 50000,
            MaxAmount = 1000,
        });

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
