namespace Cashu.Api.Dtos;

// Everything the expenses list can be narrowed down by. Every field is optional
// and the ones that are given are combined (an expense must match all of them).
public class ExpenseFilterDto
{
    // "yyyy-MM"
    public string? Month { get; set; }

    public int? CategoryId { get; set; }

    // "yyyy-MM-dd", the first day to include
    public DateTime? From { get; set; }

    // "yyyy-MM-dd", the last day to include
    public DateTime? To { get; set; }

    public decimal? MinAmount { get; set; }

    public decimal? MaxAmount { get; set; }

    // Part of the note to look for, ignoring upper and lower case
    public string? Search { get; set; }
}
