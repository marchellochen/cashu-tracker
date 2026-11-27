using ExpenseTracker.Api.Data;
using ExpenseTracker.Api.Dtos;
using ExpenseTracker.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Api.Controllers;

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

        return SummaryCalculator.Build(monthStart, rows);
    }
}
