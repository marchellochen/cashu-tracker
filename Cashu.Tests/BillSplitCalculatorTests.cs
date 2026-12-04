using Cashu.Api.Models;
using Cashu.Api.Services;
using Xunit;

namespace Cashu.Tests;

public class BillSplitCalculatorTests
{
    private static List<SplitPerson> People(params string[] names)
    {
        return names.Select(name => new SplitPerson(name, false)).ToList();
    }

    [Fact]
    public void Build_GivesEachPersonTheItemsTheyHad()
    {
        var people = People("Andi", "Budi");

        var items = new List<SplitItem>
        {
            new("Nasi goreng", 30000, [0]),
            new("Es teh", 10000, [1]),
        };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Equal(30000, split.People[0].Total);
        Assert.Equal(10000, split.People[1].Total);
        Assert.Equal(40000, split.Subtotal);
        Assert.Equal(40000, split.Total);
    }

    [Fact]
    public void Build_SplitsASharedItemEvenly()
    {
        var people = People("Andi", "Budi");

        var items = new List<SplitItem> { new("Pizza", 60000, [0, 1]) };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Equal(30000, split.People[0].Total);
        Assert.Equal(30000, split.People[1].Total);
        Assert.Equal(2, split.People[0].Items[0].SharedBy);
    }

    [Fact]
    public void Build_SharesOfAnUnevenItemStillAddUpToItsPrice()
    {
        var people = People("Andi", "Budi", "Citra");

        var items = new List<SplitItem> { new("Pizza", 100000, [0, 1, 2]) };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Equal(100000, split.People.Sum(person => person.Total));
        Assert.All(split.People, person => Assert.InRange(person.Total, 33333, 33334));
    }

    [Fact]
    public void Build_DividesAnEqualChargeEvenlyEvenIfSomeoneOrderedLess()
    {
        var people = People("Andi", "Budi", "Citra");

        var items = new List<SplitItem>
        {
            new("Steak", 150000, [0]),
            new("Water", 5000, [1]),
            new("Salad", 25000, [2]),
        };

        var charges = new List<SplitCharge> { new("Tax", 30000, ChargeSplitMode.Equal) };

        var split = BillSplitCalculator.Build(people, items, charges);

        Assert.All(split.People, person => Assert.Equal(10000, person.ChargesTotal));
        Assert.Equal(160000, split.People[0].Total);
        Assert.Equal(15000, split.People[1].Total);
    }

    [Fact]
    public void Build_DividesAProportionalChargeByWhatEachPersonOrdered()
    {
        var people = People("Andi", "Budi");

        var items = new List<SplitItem>
        {
            new("Salad", 20000, [0]),
            new("Steak", 80000, [1]),
        };

        var charges = new List<SplitCharge> { new("Tax", 10000, ChargeSplitMode.Proportional) };

        var split = BillSplitCalculator.Build(people, items, charges);

        Assert.Equal(2000, split.People[0].ChargesTotal);
        Assert.Equal(8000, split.People[1].ChargesTotal);
    }

    [Fact]
    public void Build_ChargesAPersonWhoOrderedNothingTheirEqualSharePlainly()
    {
        var people = People("Andi", "Budi");

        var items = new List<SplitItem> { new("Burger", 50000, [0]) };

        var charges = new List<SplitCharge> { new("Service", 10000, ChargeSplitMode.Equal) };

        var split = BillSplitCalculator.Build(people, items, charges);

        Assert.Equal(5000, split.People[1].Total);
    }

    [Fact]
    public void Build_PersonTotalsAlwaysAddUpToTheBillTotal()
    {
        var items = new List<SplitItem>
        {
            new("A", 33333, [0, 1, 2]),
            new("B", 10001, [1, 2, 3]),
            new("C", 99999, [0, 3]),
            new("D", 7, [0, 1, 2, 3]),
        };

        var charges = new List<SplitCharge>
        {
            new("Tax", 14999, ChargeSplitMode.Equal),
            new("Service", 20001, ChargeSplitMode.Proportional),
            new("Tip", 1, ChargeSplitMode.Proportional),
        };

        var split = BillSplitCalculator.Build(People("A", "B", "C", "D"), items, charges);

        Assert.Equal(split.Total, split.People.Sum(person => person.Total));
        Assert.Equal(178341, split.Total);
    }

    [Fact]
    public void Build_LeftoverRupiahRotateBetweenItemsInsteadOfAlwaysHittingTheFirstPerson()
    {
        var people = People("Andi", "Budi", "Citra");

        var items = new List<SplitItem>
        {
            new("Pizza", 100000, [0, 1, 2]),
            new("Pasta", 100000, [0, 1, 2]),
        };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Equal(33334, split.People[0].Items[0].Amount);
        Assert.Equal(33333, split.People[0].Items[1].Amount);
        Assert.Equal(33334, split.People[1].Items[1].Amount);
    }

    [Fact]
    public void Build_TellsEveryoneExceptThePayerWhatTheyOweThem()
    {
        var people = new List<SplitPerson>
        {
            new("Andi", true),
            new("Budi", false),
        };

        var items = new List<SplitItem>
        {
            new("Nasi", 30000, [0]),
            new("Mie", 20000, [1]),
        };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Equal("Andi", split.PayerName);
        Assert.Equal(0, split.People[0].OwesPayer);
        Assert.Equal(20000, split.People[1].OwesPayer);
    }

    [Fact]
    public void Build_OwesNothingWhenNobodyPaid()
    {
        var people = People("Andi", "Budi");

        var items = new List<SplitItem> { new("Nasi", 30000, [0, 1]) };

        var split = BillSplitCalculator.Build(people, items, []);

        Assert.Null(split.PayerName);
        Assert.All(split.People, person => Assert.Equal(0, person.OwesPayer));
    }

    [Fact]
    public void Allocate_SplitsEquallyWhenEveryWeightIsZero()
    {
        var shares = BillSplitCalculator.Allocate(100, [0m, 0m, 0m, 0m]);

        Assert.Equal(100, shares.Sum());
        Assert.All(shares, share => Assert.Equal(25, share));
    }

    [Fact]
    public void Allocate_RejectsAmountsThatAreNotWholeRupiah()
    {
        Assert.Throws<ArgumentException>(() => BillSplitCalculator.Allocate(100.5m, [1m, 1m]));
    }
}
