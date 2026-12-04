using Cashu.Api.Dtos;
using Cashu.Api.Models;
using Cashu.Api.Services;
using Xunit;

namespace Cashu.Tests;

public class BillInputValidatorTests
{
    private static BillInputDto ValidBill()
    {
        return new BillInputDto
        {
            People =
            [
                new BillPersonInputDto { Name = "Andi" },
                new BillPersonInputDto { Name = "Budi" },
            ],
            Items =
            [
                new BillItemInputDto { Name = "Nasi", Price = 30000, PersonIndexes = [0] },
                new BillItemInputDto { Name = "Pizza", Price = 60000, PersonIndexes = [0, 1] },
            ],
            Charges =
            [
                new BillChargeInputDto { Label = "Tax", Amount = 9000, Mode = ChargeSplitMode.Equal },
            ],
            PayerIndex = 0,
        };
    }

    [Fact]
    public void Validate_AcceptsAWellFormedBill()
    {
        Assert.Null(BillInputValidator.Validate(ValidBill()));
    }

    [Fact]
    public void Validate_RejectsTheSameNameTwiceIgnoringCase()
    {
        var bill = ValidBill();

        bill.People[1].Name = " andi ";

        Assert.NotNull(BillInputValidator.Validate(bill));
    }

    [Fact]
    public void Validate_RejectsABlankName()
    {
        var bill = ValidBill();

        bill.People[1].Name = "   ";

        Assert.NotNull(BillInputValidator.Validate(bill));
    }

    [Fact]
    public void Validate_RejectsAPayerWhoIsNotOnTheBill()
    {
        var bill = ValidBill();

        bill.PayerIndex = 5;

        Assert.NotNull(BillInputValidator.Validate(bill));
    }

    [Fact]
    public void Validate_RejectsAnItemNobodyHad()
    {
        var bill = ValidBill();

        bill.Items[0].PersonIndexes = [];

        Assert.NotNull(BillInputValidator.Validate(bill));
    }

    [Fact]
    public void Validate_RejectsAnItemAssignedToSomeoneWhoIsNotOnTheBill()
    {
        var bill = ValidBill();

        bill.Items[0].PersonIndexes = [2];

        Assert.NotNull(BillInputValidator.Validate(bill));
    }

    [Fact]
    public void Validate_RejectsPricesAndChargesThatAreNotWholeRupiah()
    {
        var withPrice = ValidBill();

        withPrice.Items[0].Price = 100.5m;

        var withCharge = ValidBill();

        withCharge.Charges[0].Amount = 10.25m;

        Assert.NotNull(BillInputValidator.Validate(withPrice));
        Assert.NotNull(BillInputValidator.Validate(withCharge));
    }
}
