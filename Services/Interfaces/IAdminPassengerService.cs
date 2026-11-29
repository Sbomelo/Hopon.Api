using Hopon.Api.DTOs.Admin;

namespace Hopon.Api.Services.Interfaces;

public interface IAdminPassengerService
{
    Task<List<AdminPassengerRow>> ListAsync();
    Task<AdminSaveResult> CreateAsync(CreatePassengerInput input);
}
