using System.ComponentModel.DataAnnotations;

namespace ExpenseTracker.Api.Dtos;

public class SaveCategoryDto
{
    [Required]
    [MaxLength(50)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^#[0-9a-fA-F]{6}$", ErrorMessage = "Color must look like #4f46e5.")]
    public string Color { get; set; } = string.Empty;
}
