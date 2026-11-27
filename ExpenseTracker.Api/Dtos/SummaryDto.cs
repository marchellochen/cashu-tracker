namespace ExpenseTracker.Api.Dtos;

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

public class SummaryDto
{
    public string Month { get; set; } = string.Empty;

    public decimal Total { get; set; }

    public int Count { get; set; }

    public List<CategoryTotalDto> ByCategory { get; set; } = [];

    public List<MonthTotalDto> LastMonths { get; set; } = [];
}
