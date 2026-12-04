using Cashu.Api.Dtos;
using Cashu.Api.Models;

namespace Cashu.Api.Services;

public record SplitPerson(string Name, bool IsPayer);

// PersonIndexes are positions in the people list
public record SplitItem(string Name, decimal Price, IReadOnlyList<int> PersonIndexes);

public record SplitCharge(string Label, decimal Amount, ChargeSplitMode Mode);

public static class BillSplitCalculator
{
    // Works out what each person owes. Everything is in whole rupiah, and every
    // split adds up exactly: shares of an item add up to its price, shares of a
    // charge add up to the charge, so the totals always add up to the bill.
    public static BillSplitDto Build(
        IReadOnlyList<SplitPerson> people,
        IReadOnlyList<SplitItem> items,
        IReadOnlyList<SplitCharge> charges)
    {
        var itemLines = people.Select(_ => new List<ItemShareDto>()).ToList();

        var chargeLines = people.Select(_ => new List<ChargeShareDto>()).ToList();

        var itemTotals = new decimal[people.Count];

        var chargeTotals = new decimal[people.Count];

        for (var itemPosition = 0; itemPosition < items.Count; itemPosition++)
        {
            var item = items[itemPosition];

            var sharers = item.PersonIndexes.Distinct().Order().ToList();

            var equalWeights = sharers.Select(_ => 1m).ToList();

            // The leftover rupiah of a shared item rotates between items instead of
            // always landing on whoever is listed first
            var shares = Allocate(item.Price, equalWeights, itemPosition);

            for (var n = 0; n < sharers.Count; n++)
            {
                var personIndex = sharers[n];

                itemLines[personIndex].Add(new ItemShareDto
                {
                    Name = item.Name,
                    Amount = shares[n],
                    SharedBy = sharers.Count,
                });

                itemTotals[personIndex] += shares[n];
            }
        }

        var everyoneEqual = people.Select(_ => 1m).ToList();

        for (var chargePosition = 0; chargePosition < charges.Count; chargePosition++)
        {
            var charge = charges[chargePosition];

            // Proportional needs somebody to have ordered something. If nobody has,
            // it falls back to an equal split.
            var weights = charge.Mode == ChargeSplitMode.Proportional && itemTotals.Sum() > 0
                ? itemTotals.ToList()
                : everyoneEqual;

            var shares = Allocate(charge.Amount, weights, chargePosition);

            for (var personIndex = 0; personIndex < people.Count; personIndex++)
            {
                chargeLines[personIndex].Add(new ChargeShareDto
                {
                    Label = charge.Label,
                    Amount = shares[personIndex],
                });

                chargeTotals[personIndex] += shares[personIndex];
            }
        }

        var payerExists = people.Any(person => person.IsPayer);

        var result = new BillSplitDto
        {
            Subtotal = items.Sum(item => item.Price),
            ChargesTotal = charges.Sum(charge => charge.Amount),
            PayerName = people.FirstOrDefault(person => person.IsPayer)?.Name,
        };

        result.Total = result.Subtotal + result.ChargesTotal;

        for (var personIndex = 0; personIndex < people.Count; personIndex++)
        {
            var person = people[personIndex];

            var total = itemTotals[personIndex] + chargeTotals[personIndex];

            result.People.Add(new PersonSplitDto
            {
                Name = person.Name,
                IsPayer = person.IsPayer,
                Items = itemLines[personIndex],
                Charges = chargeLines[personIndex],
                ItemsTotal = itemTotals[personIndex],
                ChargesTotal = chargeTotals[personIndex],
                Total = total,
                OwesPayer = payerExists && !person.IsPayer ? total : 0,
            });
        }

        return result;
    }

    // Splits a whole-rupiah total by weight so the pieces add up to the total exactly.
    // Everyone gets the rounded-down share, then the leftover rupiah go to the people
    // with the biggest fractions (the "largest remainder" method).
    public static decimal[] Allocate(decimal total, IReadOnlyList<decimal> weights, int tieOffset = 0)
    {
        if (total != decimal.Truncate(total))
        {
            throw new ArgumentException("Amounts must be whole rupiah.", nameof(total));
        }

        var count = weights.Count;

        if (count == 0)
        {
            return [];
        }

        var weightSum = weights.Sum();

        // Nothing to weigh by, so split equally
        if (weightSum <= 0)
        {
            weights = weights.Select(_ => 1m).ToList();

            weightSum = count;
        }

        var exact = weights.Select(weight => total * weight / weightSum).ToArray();

        var shares = exact.Select(decimal.Floor).ToArray();

        var leftover = (int)(total - shares.Sum());

        // Biggest fraction first. Ties go to whoever comes first after tieOffset.
        var receivers = Enumerable
            .Range(0, count)
            .OrderByDescending(index => exact[index] - shares[index])
            .ThenBy(index => (index - tieOffset % count + count) % count)
            .Take(leftover);

        foreach (var index in receivers)
        {
            shares[index] += 1;
        }

        return shares;
    }
}
