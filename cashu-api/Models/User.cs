namespace Cashu.Api.Models;

public class User
{
    public int Id { get; set; }

    public string Email { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<Category> Categories { get; set; } = [];

    public List<Expense> Expenses { get; set; } = [];

    public List<Bill> Bills { get; set; } = [];
}
