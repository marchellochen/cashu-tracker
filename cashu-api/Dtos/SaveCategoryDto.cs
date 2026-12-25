using System.ComponentModel.DataAnnotations;

namespace Cashu.Api.Dtos;

public class SaveCategoryDto
{
    [Required]
    [MaxLength(50)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^#[0-9a-fA-F]{6}$", ErrorMessage = "Color must look like #4f46e5.")]
    public string Color { get; set; } = string.Empty;

    // Optional. Leave it out for a category without a budget.
    [Range(0.01, 999999999999.99, ErrorMessage = "Budget must be greater than zero.")]
    public decimal? MonthlyBudget { get; set; }
}
