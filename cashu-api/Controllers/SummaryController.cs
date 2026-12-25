using Cashu.Api.Data;
using Cashu.Api.Dtos;
using Cashu.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Cashu.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/summary")]
public class SummaryController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SummaryDto>> Get([FromQuery] string? month)
    {
        if (!MonthParser.TryParse(month, out var monthStart))
        {
            return BadRequest(new { message = "Month must look like 2026-11." });
        }

        var userId = User.GetUserId();

        // Load this month plus the earlier months needed for the trend chart
        var windowStart = monthStart.AddMonths(-(SummaryCalculator.MonthsInTrend - 1));

        var windowEnd = monthStart.AddMonths(1);

        var data = await db.Expenses
            .Where(expense =>
                expense.UserId == userId &&
                expense.Date >= windowStart &&
                expense.Date < windowEnd)
            .Select(expense => new
            {
                expense.Date,
                expense.Amount,
                expense.CategoryId,
                CategoryName = expense.Category.Name,
                CategoryColor = expense.Category.Color,
            })
            .ToListAsync();

        var rows = data.Select(item => new SummaryRow(
            item.Date,
            item.Amount,
            item.CategoryId,
            item.CategoryName,
            item.CategoryColor));

        var summary = SummaryCalculator.Build(monthStart, rows);

        // Budgets are checked against the same month's per-category totals
        var budgetData = await db.Categories
            .Where(category => category.UserId == userId && category.MonthlyBudget != null)
            .Select(category => new
            {
                category.Id,
                category.Name,
                category.Color,
                Budget = category.MonthlyBudget ?? 0,
            })
            .ToListAsync();

        var budgetCategories = budgetData.Select(item => new BudgetCategory(
            item.Id,
            item.Name,
            item.Color,
            item.Budget));

        summary.Budgets = BudgetCalculator.Build(budgetCategories, summary.ByCategory);

        return summary;
    }
}
