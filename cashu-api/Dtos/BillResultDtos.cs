namespace Cashu.Api.Dtos;

public class ItemShareDto
{
    public string Name { get; set; } = string.Empty;

    // This person's part of the item's price
    public decimal Amount { get; set; }

    // How many people the item was split between (1 means it was theirs alone)
    public int SharedBy { get; set; }
}

public class ChargeShareDto
{
    public string Label { get; set; } = string.Empty;

    public decimal Amount { get; set; }
}

public class PersonSplitDto
{
    public string Name { get; set; } = string.Empty;

    public bool IsPayer { get; set; }

    public List<ItemShareDto> Items { get; set; } = [];

    public List<ChargeShareDto> Charges { get; set; } = [];

    public decimal ItemsTotal { get; set; }

    public decimal ChargesTotal { get; set; }

    public decimal Total { get; set; }

    // What this person still has to pay the payer back (0 for the payer, or when nobody paid)
    public decimal OwesPayer { get; set; }
}

public class BillSplitDto
{
    // Everything ordered, before any extra charges
    public decimal Subtotal { get; set; }

    public decimal ChargesTotal { get; set; }

    public decimal Total { get; set; }

    public string? PayerName { get; set; }

    public List<PersonSplitDto> People { get; set; } = [];
}

public class BillSummaryDto
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public DateTime Date { get; set; }

    public decimal Total { get; set; }

    public int PeopleCount { get; set; }
}

public class BillDetailDto
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public DateTime Date { get; set; }

    public BillSplitDto Split { get; set; } = new();
}
