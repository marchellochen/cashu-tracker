namespace Cashu.Api.Models;

public class BillItem
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public decimal Price { get; set; }

    public int BillId { get; set; }

    public Bill Bill { get; set; } = null!;

    // Who had this item. More than one person means it is shared and split evenly.
    public List<BillItemAssignment> Assignments { get; set; } = [];
}
