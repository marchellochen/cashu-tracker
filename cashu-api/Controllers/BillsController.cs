using Cashu.Api.Data;
using Cashu.Api.Dtos;
using Cashu.Api.Models;
using Cashu.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Cashu.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/bills")]
public class BillsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<BillSummaryDto>>> GetAll()
    {
        var userId = User.GetUserId();

        var rows = await db.Bills
            .Where(bill => bill.UserId == userId)
            .OrderByDescending(bill => bill.Date)
            .ThenByDescending(bill => bill.Id)
            .Select(bill => new
            {
                bill.Id,
                bill.Title,
                bill.Date,
                ItemsTotal = bill.Items.Sum(item => (decimal?)item.Price) ?? 0m,
                ChargesTotal = bill.Charges.Sum(charge => (decimal?)charge.Amount) ?? 0m,
                PeopleCount = bill.People.Count,
            })
            .ToListAsync();

        return rows
            .Select(row => new BillSummaryDto
            {
                Id = row.Id,
                Title = row.Title,
                Date = row.Date,
                Total = row.ItemsTotal + row.ChargesTotal,
                PeopleCount = row.PeopleCount,
            })
            .ToList();
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<BillDetailDto>> Get(int id)
    {
        var userId = User.GetUserId();

        var bill = await db.Bills
            .Include(candidate => candidate.People)
            .Include(candidate => candidate.Items)
                .ThenInclude(item => item.Assignments)
            .Include(candidate => candidate.Charges)
            .FirstOrDefaultAsync(candidate => candidate.Id == id && candidate.UserId == userId);

        if (bill is null)
        {
            return NotFound();
        }

        return BuildDetail(bill);
    }

    // Works out a split without saving anything, so the screen can show a live result
    [HttpPost("preview")]
    public ActionResult<BillSplitDto> Preview(BillInputDto dto)
    {
        var problem = BillInputValidator.Validate(dto);

        if (problem is not null)
        {
            return BadRequest(new { message = problem });
        }

        return BillSplitCalculator.Build(
            ToSplitPeople(dto),
            ToSplitItems(dto),
            ToSplitCharges(dto));
    }

    [HttpPost]
    public async Task<ActionResult<BillDetailDto>> Create(SaveBillDto dto)
    {
        var problem = BillInputValidator.Validate(dto);

        if (problem is not null)
        {
            return BadRequest(new { message = problem });
        }

        var userId = User.GetUserId();

        var title = dto.Title.Trim();

        if (title.Length == 0)
        {
            return BadRequest(new { message = "Give the bill a title." });
        }

        var people = dto.People
            .Select((person, index) => new BillPerson
            {
                Name = person.Name.Trim(),
                IsPayer = dto.PayerIndex == index,
            })
            .ToList();

        var items = dto.Items
            .Select(item => new BillItem
            {
                Name = item.Name.Trim(),
                Price = item.Price,
                Assignments = item.PersonIndexes
                    .Select(index => new BillItemAssignment { Person = people[index] })
                    .ToList(),
            })
            .ToList();

        var charges = dto.Charges
            .Select(charge => new BillCharge
            {
                Label = charge.Label.Trim(),
                Amount = charge.Amount,
                Mode = charge.Mode,
            })
            .ToList();

        var bill = new Bill
        {
            Title = title,
            Date = dto.Date.Date,
            UserId = userId,
            People = people,
            Items = items,
            Charges = charges,
        };

        db.Bills.Add(bill);

        await db.SaveChangesAsync();

        return Created($"/api/bills/{bill.Id}", BuildDetail(bill));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var userId = User.GetUserId();

        var bill = await db.Bills
            .FirstOrDefaultAsync(candidate => candidate.Id == id && candidate.UserId == userId);

        if (bill is null)
        {
            return NotFound();
        }

        // The database deletes the bill's people, items and charges with it
        db.Bills.Remove(bill);

        await db.SaveChangesAsync();

        return NoContent();
    }

    // A saved bill is split again every time it is read, so the stored data stays the
    // single source of truth and the numbers can never drift from the rules
    private static BillDetailDto BuildDetail(Bill bill)
    {
        var people = bill.People.OrderBy(person => person.Id).ToList();

        var positionById = people
            .Select((person, index) => new { person.Id, index })
            .ToDictionary(entry => entry.Id, entry => entry.index);

        var splitPeople = people
            .Select(person => new SplitPerson(person.Name, person.IsPayer))
            .ToList();

        var splitItems = bill.Items
            .OrderBy(item => item.Id)
            .Select(item => new SplitItem(
                item.Name,
                item.Price,
                item.Assignments
                    .Select(assignment => positionById[assignment.BillPersonId])
                    .Order()
                    .ToList()))
            .ToList();

        var splitCharges = bill.Charges
            .OrderBy(charge => charge.Id)
            .Select(charge => new SplitCharge(charge.Label, charge.Amount, charge.Mode))
            .ToList();

        return new BillDetailDto
        {
            Id = bill.Id,
            Title = bill.Title,
            Date = bill.Date,
            Split = BillSplitCalculator.Build(splitPeople, splitItems, splitCharges),
        };
    }

    private static List<SplitPerson> ToSplitPeople(BillInputDto dto)
    {
        return dto.People
            .Select((person, index) => new SplitPerson(person.Name.Trim(), dto.PayerIndex == index))
            .ToList();
    }

    private static List<SplitItem> ToSplitItems(BillInputDto dto)
    {
        return dto.Items
            .Select(item => new SplitItem(item.Name.Trim(), item.Price, item.PersonIndexes))
            .ToList();
    }

    private static List<SplitCharge> ToSplitCharges(BillInputDto dto)
    {
        return dto.Charges
            .Select(charge => new SplitCharge(charge.Label.Trim(), charge.Amount, charge.Mode))
            .ToList();
    }
}
