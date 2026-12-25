using Cashu.Api.Data;
using Cashu.Api.Dtos;
using Cashu.Api.Models;
using Cashu.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Cashu.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/categories")]
public class CategoriesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<CategoryDto>>> GetAll()
    {
        var userId = User.GetUserId();

        var categories = await db.Categories
            .Where(category => category.UserId == userId)
            .OrderBy(category => category.Name)
            .Select(category => new CategoryDto
            {
                Id = category.Id,
                Name = category.Name,
                Color = category.Color,
                MonthlyBudget = category.MonthlyBudget,
            })
            .ToListAsync();

        return categories;
    }

    [HttpPost]
    public async Task<ActionResult<CategoryDto>> Create(SaveCategoryDto dto)
    {
        var userId = User.GetUserId();

        var name = dto.Name.Trim();

        if (name.Length == 0)
        {
            return BadRequest(new { message = "Category name cannot be empty." });
        }

        var duplicate = await db.Categories.AnyAsync(category =>
            category.UserId == userId && category.Name.ToLower() == name.ToLower());

        if (duplicate)
        {
            return Conflict(new { message = $"You already have a category named \"{name}\"." });
        }

        var category = new Category
        {
            Name = name,
            Color = dto.Color,
            MonthlyBudget = dto.MonthlyBudget,
            UserId = userId,
        };

        db.Categories.Add(category);

        await db.SaveChangesAsync();

        return Created($"/api/categories/{category.Id}", ToDto(category));
    }

    // Sets, changes or (when MonthlyBudget is null) removes a category's monthly budget
    [HttpPut("{id:int}/budget")]
    public async Task<ActionResult<CategoryDto>> SetBudget(int id, SaveBudgetDto dto)
    {
        var userId = User.GetUserId();

        var category = await db.Categories
            .FirstOrDefaultAsync(candidate => candidate.Id == id && candidate.UserId == userId);

        if (category is null)
        {
            return NotFound();
        }

        category.MonthlyBudget = dto.MonthlyBudget;

        await db.SaveChangesAsync();

        return ToDto(category);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var userId = User.GetUserId();

        var category = await db.Categories
            .FirstOrDefaultAsync(candidate => candidate.Id == id && candidate.UserId == userId);

        if (category is null)
        {
            return NotFound();
        }

        var hasExpenses = await db.Expenses.AnyAsync(expense => expense.CategoryId == id);

        if (hasExpenses)
        {
            return Conflict(new
            {
                message = $"\"{category.Name}\" still has expenses. Delete those expenses first.",
            });
        }

        db.Categories.Remove(category);

        await db.SaveChangesAsync();

        return NoContent();
    }

    private static CategoryDto ToDto(Category category)
    {
        return new CategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Color = category.Color,
            MonthlyBudget = category.MonthlyBudget,
        };
    }
}
