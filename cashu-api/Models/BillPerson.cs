namespace Cashu.Api.Models;

public class BillPerson
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    // The person who paid the whole bill up front and is owed the money back
    public bool IsPayer { get; set; }

    public int BillId { get; set; }

    public Bill Bill { get; set; } = null!;
}
