using System.ComponentModel.DataAnnotations;
using Hopon.Api.DTOs.Admin;
using Hopon.Api.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Hopon.Api.Tests;

public class AdminPassengerTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Duplicate_in_another_format_is_rejected_for_any_account_status(bool active)
    {
        await using var database = await TestDb.CreateAsync();
        var db = database.Context;
        var service = new AdminPassengerService(db);
        var input = new CreatePassengerInput { FullName = "  Test Rider  ", PhoneNumber = "071 000 0099" };
        var created = await service.CreateAsync(input);
        Assert.True(created.Success, created.Error);
        var passenger = await db.Users.SingleAsync(user => user.Id == created.Id);
        Assert.Equal("Test Rider", passenger.FullName);
        Assert.Equal("+27710000099", passenger.PhoneNumber);
        Assert.True(passenger.IsActive);
        passenger.IsActive = active;
        await db.SaveChangesAsync();

        input.PhoneNumber = "+27 (71) 000-0099";
        var duplicate = await service.CreateAsync(input);
        Assert.False(duplicate.Success);
        Assert.Contains("already exists", duplicate.Error);
        var row = Assert.Single(await service.ListAsync(), user => user.PhoneNumber == passenger.PhoneNumber);
        Assert.Equal(active, row.IsActive);
        Assert.Equal(0, row.TicketCount);
    }

    [Fact]
    public async Task Invalid_phone_and_invalid_names_do_not_create_accounts()
    {
        await using var database = await TestDb.CreateAsync();
        var service = new AdminPassengerService(database.Context);
        var count = await database.Context.Users.CountAsync();
        var input = new CreatePassengerInput { FullName = "Test Rider", PhoneNumber = "011 000 0099" };
        var invalid = await service.CreateAsync(input);
        Assert.False(invalid.Success);
        Assert.Contains("South African mobile number", invalid.Error);
        input.PhoneNumber = "071 000 0099";
        foreach (var name in new[] { " ", new string('a', 101) })
        {
            input.FullName = name;
            await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(input));
        }
        Assert.Equal(count, await database.Context.Users.CountAsync());
    }
}
