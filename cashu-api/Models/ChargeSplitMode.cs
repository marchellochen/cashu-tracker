using System.Text.Json.Serialization;

namespace Cashu.Api.Models;

// How a shared charge (tax, service, tip...) is divided between the people on a bill.
// Serialised as text ("Equal", "Proportional") so the API stays readable.
[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ChargeSplitMode
{
    // Everyone pays the same amount
    Equal,

    // Everyone pays in proportion to what they ordered
    Proportional,
}
