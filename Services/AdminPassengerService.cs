using System.ComponentModel.DataAnnotations;
using Hopon.Api.Data;
using Hopon.Api.DTOs.Admin;
using Hopon.Api.Models;
using Hopon.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Hopon.Api.Services;

public class AdminPassengerService(HoponDbContext db) : IAdminPassengerService
{
    public Task<List<AdminPassengerRow>> ListAsync() => db.Users.AsNoTracking()
        .OrderBy(user => user.FullName).ThenBy(user => user.Id)
        .Select(user => new AdminPassengerRow(user.FullName, user.PhoneNumber, user.IsActive, user.Tickets.Count))
        .ToListAsync();

    public async Task<AdminSaveResult> CreateAsync(CreatePassengerInput input)
    {
        Validator.ValidateObject(input, new ValidationContext(input), validateAllProperties: true);
        if (!PhoneNumberNormalizer.TryNormalizeSouthAfrican(input.PhoneNumber, out var phone))
            return new(false, "Enter a valid South African mobile number.");

        const string duplicate = "A passenger with this mobile number already exists.";
        if (await db.Users.AnyAsync(user => user.PhoneNumber == phone)) return new(false, duplicate);

        var passenger = new User { FullName = input.FullName.Trim(), PhoneNumber = phone };
        db.Users.Add(passenger);
        try
        {
            await db.SaveChangesAsync();
            return new(true, Id: passenger.Id);
        }
        catch (DbUpdateException)
        {
            db.Entry(passenger).State = EntityState.Detached;
            // Another request may have inserted the same number after the first check.
            if (await db.Users.AnyAsync(user => user.PhoneNumber == phone)) return new(false, duplicate);
            throw;
        }
    }
}
