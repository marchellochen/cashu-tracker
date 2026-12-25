using Cashu.Api.Controllers;
using Cashu.Api.Dtos;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Cashu.Tests;

public class CategoriesControllerTests
{
    [Fact]
    public async Task Create_SavesTheCategoryForTheLoggedInUser()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.Create(new SaveCategoryDto { Name = " Coffee ", Color = "#112233" });

        var created = Assert.IsType<CreatedResult>(result.Result);

        var dto = Assert.IsType<CategoryDto>(created.Value);

        Assert.Equal("Coffee", dto.Name);
        Assert.Single(db.Categories);
    }

    [Fact]
    public async Task Create_SavesTheMonthlyBudget()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.Create(new SaveCategoryDto
        {
            Name = "Food",
            Color = "#112233",
            MonthlyBudget = 1500000,
        });

        var created = Assert.IsType<CreatedResult>(result.Result);

        var dto = Assert.IsType<CategoryDto>(created.Value);

        Assert.Equal(1500000, dto.MonthlyBudget);
        Assert.Equal(1500000, db.Categories.Single().MonthlyBudget);
    }

    [Fact]
    public async Task SetBudget_ChangesTheBudget()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.SetBudget(category.Id, new SaveBudgetDto { MonthlyBudget = 750000 });

        Assert.NotNull(result.Value);
        Assert.Equal(750000, result.Value.MonthlyBudget);
        Assert.Equal(750000, db.Categories.Single().MonthlyBudget);
    }

    [Fact]
    public async Task SetBudget_WithNullRemovesTheBudget()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user, "Food", 500000);

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.SetBudget(category.Id, new SaveBudgetDto { MonthlyBudget = null });

        Assert.NotNull(result.Value);
        Assert.Null(result.Value.MonthlyBudget);
        Assert.Null(db.Categories.Single().MonthlyBudget);
    }

    [Fact]
    public async Task SetBudget_ReturnsNotFoundForSomeoneElsesCategory()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var bobsCategory = TestHelpers.AddCategory(db, bob, "Food", 500000);

        var controller = TestHelpers.WithUser(new CategoriesController(db), alice.Id);

        var result = await controller.SetBudget(bobsCategory.Id, new SaveBudgetDto { MonthlyBudget = 1 });

        Assert.IsType<NotFoundResult>(result.Result);
        Assert.Equal(500000, db.Categories.Single().MonthlyBudget);
    }

    [Fact]
    public async Task Create_RejectsDuplicateNamesIgnoringCase()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        TestHelpers.AddCategory(db, user, "Food");

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.Create(new SaveCategoryDto { Name = "food", Color = "#112233" });

        Assert.IsType<ConflictObjectResult>(result.Result);
        Assert.Single(db.Categories);
    }

    [Fact]
    public async Task GetAll_ReturnsOnlyTheUsersCategories()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        TestHelpers.AddCategory(db, alice, "Food");
        TestHelpers.AddCategory(db, bob, "Games");

        var controller = TestHelpers.WithUser(new CategoriesController(db), alice.Id);

        var result = await controller.GetAll();

        Assert.NotNull(result.Value);

        var category = Assert.Single(result.Value);

        Assert.Equal("Food", category.Name);
    }

    [Fact]
    public async Task Delete_ReturnsConflictWhenTheCategoryHasExpenses()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        TestHelpers.AddExpense(db, user, category, 1000, new DateTime(2026, 11, 5));

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.Delete(category.Id);

        Assert.IsType<ConflictObjectResult>(result);
        Assert.Single(db.Categories);
    }

    [Fact]
    public async Task Delete_RemovesAnEmptyCategory()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var category = TestHelpers.AddCategory(db, user);

        var controller = TestHelpers.WithUser(new CategoriesController(db), user.Id);

        var result = await controller.Delete(category.Id);

        Assert.IsType<NoContentResult>(result);
        Assert.Empty(db.Categories);
    }

    [Fact]
    public async Task Delete_ReturnsNotFoundForSomeoneElsesCategory()
    {
        using var db = TestHelpers.CreateDb();

        var alice = TestHelpers.AddUser(db, "alice@test.com");

        var bob = TestHelpers.AddUser(db, "bob@test.com");

        var bobsCategory = TestHelpers.AddCategory(db, bob);

        var controller = TestHelpers.WithUser(new CategoriesController(db), alice.Id);

        var result = await controller.Delete(bobsCategory.Id);

        Assert.IsType<NotFoundResult>(result);
    }
}
