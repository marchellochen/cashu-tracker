namespace Cashu.Api.Models;

// Join row: one person had (a share of) one item
public class BillItemAssignment
{
    public int BillItemId { get; set; }

    public BillItem Item { get; set; } = null!;

    public int BillPersonId { get; set; }

    public BillPerson Person { get; set; } = null!;
}
