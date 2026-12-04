using Cashu.Api.Dtos;

namespace Cashu.Api.Services;

// The rules that data annotations cannot express. Returns a message for the
// first problem found, or null when the bill is fine.
public static class BillInputValidator
{
    public static string? Validate(BillInputDto dto)
    {
        var names = dto.People.Select(person => person.Name.Trim()).ToList();

        if (names.Any(name => name.Length == 0))
        {
            return "Every person needs a name.";
        }

        var duplicate = names
            .GroupBy(name => name, StringComparer.OrdinalIgnoreCase)
            .FirstOrDefault(group => group.Count() > 1);

        if (duplicate is not null)
        {
            return $"\"{duplicate.Key}\" is listed twice. Give each person a different name.";
        }

        if (dto.PayerIndex is not null && (dto.PayerIndex < 0 || dto.PayerIndex >= dto.People.Count))
        {
            return "The person who paid is not on the bill.";
        }

        foreach (var item in dto.Items)
        {
            var itemName = item.Name.Trim();

            if (itemName.Length == 0)
            {
                return "Every item needs a name.";
            }

            if (item.Price != decimal.Truncate(item.Price))
            {
                return $"The price of \"{itemName}\" must be a whole number of rupiah.";
            }

            if (item.PersonIndexes.Count == 0)
            {
                return $"Choose who had \"{itemName}\".";
            }

            if (item.PersonIndexes.Any(index => index < 0 || index >= dto.People.Count))
            {
                return $"\"{itemName}\" is assigned to someone who is not on the bill.";
            }

            if (item.PersonIndexes.Distinct().Count() != item.PersonIndexes.Count)
            {
                return $"\"{itemName}\" lists the same person twice.";
            }
        }

        foreach (var charge in dto.Charges)
        {
            var label = charge.Label.Trim();

            if (label.Length == 0)
            {
                return "Every charge needs a label.";
            }

            if (charge.Amount != decimal.Truncate(charge.Amount))
            {
                return $"\"{label}\" must be a whole number of rupiah.";
            }
        }

        return null;
    }
}
