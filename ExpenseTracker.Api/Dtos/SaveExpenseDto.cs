using System.ComponentModel.DataAnnotations;

namespace ExpenseTracker.Api.Dtos;

public class SaveExpenseDto
{
    [Range(0.01, 999999999999.99, ErrorMessage = "Amount must be greater than zero.")]
    public decimal Amount { get; set; }

    [Required]
    public DateTime Date { get; set; }

    [MaxLength(200)]
    public string? Note { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Choose a category.")]
    public int CategoryId { get; set; }
}
