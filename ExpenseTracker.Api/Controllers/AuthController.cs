using ExpenseTracker.Api.Data;
using ExpenseTracker.Api.Dtos;
using ExpenseTracker.Api.Models;
using ExpenseTracker.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AppDbContext db, TokenService tokenService) : ControllerBase
{
    private static readonly (string Name, string Color)[] DefaultCategories =
    [
        ("Food", "#ef4444"),
        ("Transport", "#3b82f6"),
        ("Shopping", "#a855f7"),
        ("Bills", "#f59e0b"),
        ("Other", "#6b7280"),
    ];

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponseDto>> Register(RegisterDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();

        var exists = await db.Users.AnyAsync(user => user.Email == email);

        if (exists)
        {
            return Conflict(new { message = "An account with this email already exists." });
        }

        var user = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
        };

        // Give every new user a few starter categories so the app is usable straight away
        foreach (var (name, color) in DefaultCategories)
        {
            user.Categories.Add(new Category { Name = name, Color = color });
        }

        db.Users.Add(user);

        await db.SaveChangesAsync();

        return Ok(new AuthResponseDto
        {
            Token = tokenService.CreateToken(user),
            Email = user.Email,
        });
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponseDto>> Login(LoginDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();

        var user = await db.Users.FirstOrDefaultAsync(candidate => candidate.Email == email);

        if (user is null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Email or password is incorrect." });
        }

        return Ok(new AuthResponseDto
        {
            Token = tokenService.CreateToken(user),
            Email = user.Email,
        });
    }
}
