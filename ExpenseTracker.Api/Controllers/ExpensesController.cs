using ExpenseTracker.Api.Data;
using ExpenseTracker.Api.Dtos;
using ExpenseTracker.Api.Models;
using ExpenseTracker.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/expenses")]
public class ExpensesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<ExpenseDto>>> GetAll(
        [FromQuery] string? month,
        [FromQuery] int? categoryId)
    {
        var userId = User.GetUserId();

        var query = db.Expenses.Where(expense => expense.UserId == userId);

        if (!string.IsNullOrEmpty(month))
        {
            if (!MonthParser.TryParse(month, out var start))
            {
                return BadRequest(new { message = "Month must look like 2026-11." });
            }

            var end = start.AddMonths(1);

            query = query.Where(expense => expense.Date >= start && expense.Date < end);
        }

        if (categoryId is not null)
        {
            query = query.Where(expense => expense.CategoryId == categoryId);
        }

        var expenses = await query
            .OrderByDescending(expense => expense.Date)
            .ThenByDescending(expense => expense.Id)
            .Select(expense => new ExpenseDto
            {
                Id = expense.Id,
                Amount = expense.Amount,
                Date = expense.Date,
                Note = expense.Note,
                CategoryId = expense.CategoryId,
                CategoryName = expense.Category.Name,
                CategoryColor = expense.Category.Color,
            })
            .ToListAsync();

        return expenses;
    }

    [HttpPost]
    public async Task<ActionResult<ExpenseDto>> Create(SaveExpenseDto dto)
    {
        var userId = User.GetUserId();

        // The category must exist and belong to the logged-in user
        var category = await db.Categories
            .FirstOrDefaultAsync(candidate =>
                candidate.Id == dto.CategoryId && candidate.UserId == userId);

        if (category is null)
        {
            return BadRequest(new { message = "That category does not exist." });
        }

        var note = string.IsNullOrWhiteSpace(dto.Note) ? null : dto.Note.Trim();

        var expense = new Expense
        {
            Amount = dto.Amount,
            Date = dto.Date.Date,
            Note = note,
            CategoryId = category.Id,
            UserId = userId,
        };

        db.Expenses.Add(expense);

        await db.SaveChangesAsync();

        var result = new ExpenseDto
        {
            Id = expense.Id,
            Amount = expense.Amount,
            Date = expense.Date,
            Note = expense.Note,
            CategoryId = category.Id,
            CategoryName = category.Name,
            CategoryColor = category.Color,
        };

        return Created($"/api/expenses/{expense.Id}", result);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var userId = User.GetUserId();

        var expense = await db.Expenses
            .FirstOrDefaultAsync(candidate => candidate.Id == id && candidate.UserId == userId);

        if (expense is null)
        {
            return NotFound();
        }

        db.Expenses.Remove(expense);

        await db.SaveChangesAsync();

        return NoContent();
    }
}
