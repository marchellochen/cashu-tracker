using System.Text.Json.Serialization;

namespace Cashu.Api.Models;

// How a category's spending compares with its monthly budget.
// Serialised as text ("Ok", "Near", "Over") so the API stays readable.
[JsonConverter(typeof(JsonStringEnumConverter))]
public enum BudgetStatus
{
    // Comfortably within the budget
    Ok,

    // Close to the limit (see BudgetCalculator.NearThreshold)
    Near,

    // More has been spent than the budget allows
    Over,
}
