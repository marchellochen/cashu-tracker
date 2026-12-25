using System.ComponentModel.DataAnnotations;

namespace Cashu.Api.Dtos;

public class SaveBudgetDto
{
    // Send null to remove the budget from the category
    [Range(0.01, 999999999999.99, ErrorMessage = "Budget must be greater than zero.")]
    public decimal? MonthlyBudget { get; set; }
}
