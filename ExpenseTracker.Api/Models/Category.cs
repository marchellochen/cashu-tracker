namespace ExpenseTracker.Api.Models;

public class Category
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Color { get; set; } = "#4f46e5";

    public int UserId { get; set; }

    public User User { get; set; } = null!;

    public List<Expense> Expenses { get; set; } = [];
}
