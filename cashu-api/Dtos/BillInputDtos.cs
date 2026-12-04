using System.ComponentModel.DataAnnotations;
using Cashu.Api.Models;

namespace Cashu.Api.Dtos;

public class BillPersonInputDto
{
    [Required]
    [MaxLength(50)]
    public string Name { get; set; } = string.Empty;
}

public class BillItemInputDto
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Range(1, 999999999999.0, ErrorMessage = "Item prices must be greater than zero.")]
    public decimal Price { get; set; }

    // Positions in the bill's People list. More than one person means the item is shared.
    [Required]
    [MinLength(1, ErrorMessage = "Choose who had each item.")]
    public List<int> PersonIndexes { get; set; } = [];
}

public class BillChargeInputDto
{
    [Required]
    [MaxLength(50)]
    public string Label { get; set; } = string.Empty;

    [Range(1, 999999999999.0, ErrorMessage = "Charges must be greater than zero.")]
    public decimal Amount { get; set; }

    public ChargeSplitMode Mode { get; set; } = ChargeSplitMode.Equal;
}

// Everything needed to work out a split. Used on its own for the live preview.
public class BillInputDto
{
    [Required]
    [MinLength(2, ErrorMessage = "Add at least two people.")]
    [MaxLength(20, ErrorMessage = "A bill can have at most 20 people.")]
    public List<BillPersonInputDto> People { get; set; } = [];

    [Required]
    [MinLength(1, ErrorMessage = "Add at least one item.")]
    [MaxLength(100, ErrorMessage = "A bill can have at most 100 items.")]
    public List<BillItemInputDto> Items { get; set; } = [];

    [MaxLength(10, ErrorMessage = "A bill can have at most 10 extra charges.")]
    public List<BillChargeInputDto> Charges { get; set; } = [];

    // Position in People of whoever paid the bill, if anyone did
    public int? PayerIndex { get; set; }
}

// A bill to keep: the split input plus a title and a date
public class SaveBillDto : BillInputDto
{
    [Required]
    [MaxLength(100)]
    public string Title { get; set; } = string.Empty;

    [Required]
    public DateTime Date { get; set; }
}
