namespace Cashu.Api.Models;

public class Bill
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public DateTime Date { get; set; }

    public int UserId { get; set; }

    public User User { get; set; } = null!;

    public List<BillPerson> People { get; set; } = [];

    public List<BillItem> Items { get; set; } = [];

    public List<BillCharge> Charges { get; set; } = [];
}
