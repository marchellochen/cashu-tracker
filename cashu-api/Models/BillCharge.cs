namespace Cashu.Api.Models;

public class BillCharge
{
    public int Id { get; set; }

    public string Label { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public ChargeSplitMode Mode { get; set; } = ChargeSplitMode.Equal;

    public int BillId { get; set; }

    public Bill Bill { get; set; } = null!;
}
