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
[Route("api/expenses")]
public class ExpensesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<ExpenseDto>>> GetAll([FromQuery] ExpenseFilterDto filter)
    {
        var userId = User.GetUserId();

        if (filter.From is not null && filter.To is not null && filter.From > filter.To)
        {
            return BadRequest(new { message = "The start date cannot be after the end date." });
        }

        if (filter.MinAmount is not null && filter.MaxAmount is not null
            && filter.MinAmount > filter.MaxAmount)
        {
            return BadRequest(new { message = "The minimum amount cannot be above the maximum." });
        }

        var query = db.Expenses.Where(expense => expense.UserId == userId);

        if (!string.IsNullOrEmpty(filter.Month))
        {
            if (!MonthParser.TryParse(filter.Month, out var start))
            {
                return BadRequest(new { message = "Month must look like 2026-11." });
            }

            var end = start.AddMonths(1);

            query = query.Where(expense => expense.Date >= start && expense.Date < end);
        }

        if (filter.CategoryId is not null)
        {
            var categoryId = filter.CategoryId.Value;

            query = query.Where(expense => expense.CategoryId == categoryId);
        }

        if (filter.From is not null)
        {
            var fromDate = filter.From.Value.Date;

            query = query.Where(expense => expense.Date >= fromDate);
        }

        if (filter.To is not null)
        {
            var toDate = filter.To.Value.Date;

            query = query.Where(expense => expense.Date <= toDate);
        }

        if (filter.MinAmount is not null)
        {
            var minAmount = filter.MinAmount.Value;

            query = query.Where(expense => expense.Amount >= minAmount);
        }

        if (filter.MaxAmount is not null)
        {
            var maxAmount = filter.MaxAmount.Value;

            query = query.Where(expense => expense.Amount <= maxAmount);
        }

        var search = filter.Search?.Trim().ToLower();

        if (!string.IsNullOrEmpty(search))
        {
            query = query.Where(expense =>
                expense.Note != null && expense.Note.ToLower().Contains(search));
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
