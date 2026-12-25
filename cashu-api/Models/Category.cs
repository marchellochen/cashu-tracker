namespace Cashu.Api.Models;

public class Category
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Color { get; set; } = "#4f46e5";

    // How much the user wants to spend on this category each month. Null means no budget.
    public decimal? MonthlyBudget { get; set; }

    public int UserId { get; set; }

    public User User { get; set; } = null!;

    public List<Expense> Expenses { get; set; } = [];
}
