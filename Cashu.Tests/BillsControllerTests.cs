using Cashu.Api.Controllers;
using Cashu.Api.Dtos;
using Cashu.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Cashu.Tests;

public class BillsControllerTests
{
    // Andi paid. Andi had the nasi, Budi had the es teh, they shared the pizza, tax split equally.
    private static SaveBillDto DinnerBill()
    {
        return new SaveBillDto
        {
            Title = "  Dinner  ",
            Date = new DateTime(2026, 12, 1, 19, 30, 0),
            PayerIndex = 0,
            People =
            [
                new BillPersonInputDto { Name = "Andi" },
                new BillPersonInputDto { Name = "Budi" },
            ],
            Items =
            [
                new BillItemInputDto { Name = "Nasi goreng", Price = 30000, PersonIndexes = [0] },
                new BillItemInputDto { Name = "Es teh", Price = 10000, PersonIndexes = [1] },
                new BillItemInputDto { Name = "Pizza", Price = 60000, PersonIndexes = [0, 1] },
            ],
            Charges =
            [
                new BillChargeInputDto { Label = "Tax", Amount = 8000, Mode = ChargeSplitMode.Equal },
            ],
        };
    }

    [Fact]
    public async Task Create_SavesTheBillAndReturnsTheSplit()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new BillsController(db), user.Id);

        var result = await controller.Create(DinnerBill());

        var created = Assert.IsType<CreatedResult>(result.Result);

        var detail = Assert.IsType<BillDetailDto>(created.Value);

        Assert.Equal("Dinner", detail.Title);
        Assert.Equal(108000, detail.Split.Total);
        Assert.Equal("Andi", detail.Split.PayerName);
        Assert.Equal(64000, detail.Split.People[0].Total);
        Assert.Equal(44000, detail.Split.People[1].Total);
        Assert.Equal(44000, detail.Split.People[1].OwesPayer);
        Assert.Single(db.Bills);
        Assert.Equal(2, db.BillPeople.Count());
        Assert.Equal(4, db.BillItemAssignments.Count());
    }

    [Fact]
    public async Task Get_ReturnsTheSameSplitThatCreateDid()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new BillsController(db), user.Id);

        var created = await controller.Create(DinnerBill());

        var createdDetail = Assert.IsType<BillDetailDto>(
            Assert.IsType<CreatedResult>(created.Result).Value);

        var result = await controller.Get(createdDetail.Id);

        var detail = Assert.IsType<BillDetailDto>(result.Value);

        Assert.Equal(createdDetail.Split.Total, detail.Split.Total);
        Assert.Equal(64000, detail.Split.People[0].Total);
        Assert.Equal(44000, detail.Split.People[1].Total);
    }

    [Fact]
    public async Task Get_HidesBillsOwnedBySomeoneElse()
    {
        using var db = TestHelpers.CreateDb();

        var owner = TestHelpers.AddUser(db, "owner@test.com");

        var other = TestHelpers.AddUser(db, "other@test.com");

        var created = await TestHelpers.WithUser(new BillsController(db), owner.Id)
            .Create(DinnerBill());

        var id = Assert.IsType<BillDetailDto>(
            Assert.IsType<CreatedResult>(created.Result).Value).Id;

        var result = await TestHelpers.WithUser(new BillsController(db), other.Id).Get(id);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task GetAll_ListsOnlyOwnBillsWithTheirTotals()
    {
        using var db = TestHelpers.CreateDb();

        var owner = TestHelpers.AddUser(db, "owner@test.com");

        var other = TestHelpers.AddUser(db, "other@test.com");

        await TestHelpers.WithUser(new BillsController(db), owner.Id).Create(DinnerBill());

        await TestHelpers.WithUser(new BillsController(db), other.Id).Create(DinnerBill());

        var result = await TestHelpers.WithUser(new BillsController(db), owner.Id).GetAll();

        var bills = Assert.IsType<List<BillSummaryDto>>(result.Value);

        var bill = Assert.Single(bills);

        Assert.Equal(108000, bill.Total);
        Assert.Equal(2, bill.PeopleCount);
    }

    [Fact]
    public async Task Create_RejectsTwoPeopleWithTheSameName()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var bill = DinnerBill();

        bill.People[1].Name = "andi";

        var result = await TestHelpers.WithUser(new BillsController(db), user.Id).Create(bill);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Empty(db.Bills);
    }

    [Fact]
    public void Preview_ReturnsTheSplitWithoutSavingAnything()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var result = TestHelpers.WithUser(new BillsController(db), user.Id).Preview(DinnerBill());

        var split = Assert.IsType<BillSplitDto>(result.Value);

        Assert.Equal(108000, split.Total);
        Assert.Empty(db.Bills);
    }

    [Fact]
    public async Task Delete_RemovesOwnBill()
    {
        using var db = TestHelpers.CreateDb();

        var user = TestHelpers.AddUser(db, "a@test.com");

        var controller = TestHelpers.WithUser(new BillsController(db), user.Id);

        var created = await controller.Create(DinnerBill());

        var id = Assert.IsType<BillDetailDto>(
            Assert.IsType<CreatedResult>(created.Result).Value).Id;

        var result = await controller.Delete(id);

        Assert.IsType<NoContentResult>(result);
        Assert.Empty(db.Bills);
    }

    [Fact]
    public async Task Delete_RefusesBillsOwnedBySomeoneElse()
    {
        using var db = TestHelpers.CreateDb();

        var owner = TestHelpers.AddUser(db, "owner@test.com");

        var other = TestHelpers.AddUser(db, "other@test.com");

        var created = await TestHelpers.WithUser(new BillsController(db), owner.Id)
            .Create(DinnerBill());

        var id = Assert.IsType<BillDetailDto>(
            Assert.IsType<CreatedResult>(created.Result).Value).Id;

        var result = await TestHelpers.WithUser(new BillsController(db), other.Id).Delete(id);

        Assert.IsType<NotFoundResult>(result);
        Assert.Single(db.Bills);
    }
}
