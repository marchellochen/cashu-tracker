using System.Security.Claims;
using Cashu.Api.Data;
using Cashu.Api.Models;
using Cashu.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Cashu.Tests;

public static class TestHelpers
{
    // A fresh in-memory database for every test, so tests never affect each other
    public static AppDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new AppDbContext(options);
    }

    public static User AddUser(AppDbContext db, string email)
    {
        var user = new User { Email = email, PasswordHash = "not-a-real-hash" };

        db.Users.Add(user);

        db.SaveChanges();

        return user;
    }

    public static Category AddCategory(
        AppDbContext db,
        User user,
        string name = "Food",
        decimal? monthlyBudget = null)
    {
        var category = new Category
        {
            Name = name,
            Color = "#ef4444",
            MonthlyBudget = monthlyBudget,
            UserId = user.Id,
        };

        db.Categories.Add(category);

        db.SaveChanges();

        return category;
    }

    public static Expense AddExpense(
        AppDbContext db,
        User user,
        Category category,
        decimal amount,
        DateTime date,
        string? note = null)
    {
        var expense = new Expense
        {
            Amount = amount,
            Date = date,
            Note = note,
            CategoryId = category.Id,
            UserId = user.Id,
        };

        db.Expenses.Add(expense);

        db.SaveChanges();

        return expense;
    }

    // Makes the controller behave as if this user were logged in
    public static T WithUser<T>(T controller, int userId) where T : ControllerBase
    {
        var identity = new ClaimsIdentity(
            [new Claim(ClaimsPrincipalExtensions.UserIdClaimType, userId.ToString())],
            "test");

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) },
        };

        return controller;
    }
}
