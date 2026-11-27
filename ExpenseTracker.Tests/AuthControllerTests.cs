using ExpenseTracker.Api.Controllers;
using ExpenseTracker.Api.Dtos;
using ExpenseTracker.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace ExpenseTracker.Tests;

public class AuthControllerTests
{
    private static TokenService CreateTokenService()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "test-key-that-is-at-least-thirty-two-characters-long",
                ["Jwt:Issuer"] = "ExpenseTracker",
                ["Jwt:Audience"] = "ExpenseTrackerWeb",
            })
            .Build();

        return new TokenService(configuration);
    }

    [Fact]
    public async Task Register_CreatesTheUserWithStarterCategoriesAndReturnsAToken()
    {
        using var db = TestHelpers.CreateDb();

        var controller = new AuthController(db, CreateTokenService());

        var result = await controller.Register(new RegisterDto
        {
            Email = "  New@Test.com ",
            Password = "password123",
        });

        var ok = Assert.IsType<OkObjectResult>(result.Result);

        var response = Assert.IsType<AuthResponseDto>(ok.Value);

        Assert.Equal("new@test.com", response.Email);
        Assert.False(string.IsNullOrWhiteSpace(response.Token));
        Assert.Single(db.Users);
        Assert.Equal(5, db.Categories.Count());
    }

    [Fact]
    public async Task Register_RejectsAnEmailThatIsAlreadyUsed()
    {
        using var db = TestHelpers.CreateDb();

        TestHelpers.AddUser(db, "taken@test.com");

        var controller = new AuthController(db, CreateTokenService());

        var result = await controller.Register(new RegisterDto
        {
            Email = "TAKEN@test.com",
            Password = "password123",
        });

        Assert.IsType<ConflictObjectResult>(result.Result);
        Assert.Single(db.Users);
    }

    [Fact]
    public async Task Login_SucceedsWithTheRightPassword()
    {
        using var db = TestHelpers.CreateDb();

        var controller = new AuthController(db, CreateTokenService());

        await controller.Register(new RegisterDto { Email = "a@test.com", Password = "password123" });

        var result = await controller.Login(new LoginDto { Email = "a@test.com", Password = "password123" });

        Assert.IsType<OkObjectResult>(result.Result);
    }

    [Fact]
    public async Task Login_FailsWithTheWrongPassword()
    {
        using var db = TestHelpers.CreateDb();

        var controller = new AuthController(db, CreateTokenService());

        await controller.Register(new RegisterDto { Email = "a@test.com", Password = "password123" });

        var result = await controller.Login(new LoginDto { Email = "a@test.com", Password = "wrong-password" });

        Assert.IsType<UnauthorizedObjectResult>(result.Result);
    }

    [Fact]
    public async Task Login_FailsForAnUnknownEmail()
    {
        using var db = TestHelpers.CreateDb();

        var controller = new AuthController(db, CreateTokenService());

        var result = await controller.Login(new LoginDto { Email = "nobody@test.com", Password = "password123" });

        Assert.IsType<UnauthorizedObjectResult>(result.Result);
    }
}
