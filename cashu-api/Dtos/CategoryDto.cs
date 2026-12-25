namespace Cashu.Api.Dtos;

public class CategoryDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Color { get; set; } = string.Empty;

    // Null when the category has no budget
    public decimal? MonthlyBudget { get; set; }
}
