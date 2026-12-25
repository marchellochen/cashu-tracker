using Cashu.Api.Dtos;
using Cashu.Api.Models;

namespace Cashu.Api.Services;

public record BudgetCategory(
    int CategoryId,
    string CategoryName,
    string CategoryColor,
    decimal Budget);

public static class BudgetCalculator
{
    // Spending at or above this share of the budget counts as "near" the limit
    public const decimal NearThreshold = 0.8m;

    // Compares each category's budget with what was spent on it in the month.
    // totals are the month's per-category totals (categories with no spending are absent).
    // The result is sorted so the categories closest to (or past) their limit come first.
    public static List<BudgetStatusDto> Build(
        IEnumerable<BudgetCategory> categories,
        IEnumerable<CategoryTotalDto> totals)
    {
        var spentByCategory = totals.ToDictionary(total => total.CategoryId, total => total.Total);

        return categories
            .Where(category => category.Budget > 0)
            .Select(category =>
            {
                var spent = spentByCategory.GetValueOrDefault(category.CategoryId);

                return new BudgetStatusDto
                {
                    CategoryId = category.CategoryId,
                    CategoryName = category.CategoryName,
                    CategoryColor = category.CategoryColor,
                    Budget = category.Budget,
                    Spent = spent,
                    Remaining = category.Budget - spent,
                    PercentUsed = (int)Math.Round(
                        spent / category.Budget * 100,
                        MidpointRounding.AwayFromZero),
                    Status = GetStatus(spent, category.Budget),
                };
            })
            .OrderByDescending(status => status.Spent / status.Budget)
            .ThenBy(status => status.CategoryName)
            .ToList();
    }

    public static BudgetStatus GetStatus(decimal spent, decimal budget)
    {
        if (spent > budget)
        {
            return BudgetStatus.Over;
        }

        if (spent >= budget * NearThreshold)
        {
            return BudgetStatus.Near;
        }

        return BudgetStatus.Ok;
    }
}
