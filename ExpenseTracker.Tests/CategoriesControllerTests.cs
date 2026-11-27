using ExpenseTracker.Api.Controllers;
using ExpenseTracker.Api.Dtos;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace ExpenseTracker.Tests;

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
