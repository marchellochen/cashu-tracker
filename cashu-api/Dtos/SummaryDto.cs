using Cashu.Api.Models;

namespace Cashu.Api.Dtos;

public class CategoryTotalDto
{
    public int CategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public string CategoryColor { get; set; } = string.Empty;

    public decimal Total { get; set; }
}

public class MonthTotalDto
{
    // "yyyy-MM"
    public string Month { get; set; } = string.Empty;

    public decimal Total { get; set; }
}

public class BudgetStatusDto
{
    public int CategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public string CategoryColor { get; set; } = string.Empty;

    public decimal Budget { get; set; }

    public decimal Spent { get; set; }

    // Budget minus spent. Negative once the budget is exceeded.
    public decimal Remaining { get; set; }

    // Whole percent of the budget that has been spent. Can go above 100.
    public int PercentUsed { get; set; }

    public BudgetStatus Status { get; set; }
}

public class SummaryDto
{
    public string Month { get; set; } = string.Empty;

    public decimal Total { get; set; }

    public int Count { get; set; }

    public List<CategoryTotalDto> ByCategory { get; set; } = [];

    public List<MonthTotalDto> LastMonths { get; set; } = [];

    // One entry for every category that has a monthly budget, most used first
    public List<BudgetStatusDto> Budgets { get; set; } = [];
}
